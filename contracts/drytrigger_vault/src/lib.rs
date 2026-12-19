#![no_std]

use soroban_sdk::{contract, contracterror, contractimpl, contracttype, token, Address, BytesN, Env};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Policy {
    pub farmer: Address,
    pub lat_e6: i32,
    pub lon_e6: i32,
    pub threshold_mm: u32,
    pub payout_amount: i128,
    pub max_divergence_mm: u32,
    pub duration_ms: u64,
    pub created_at_ms: u64,
    pub active: bool,
    pub settled: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct WeatherReport {
    pub source_a_mm: u32,
    pub source_b_mm: u32,
    pub settled_mm: u32,
    pub payload_hash: BytesN<32>,
    pub observed_at_ms: u64,
    pub triggered: bool,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Oracle,
    Token,
    MaxStalenessMs,
    PolicyCount,
    Policy(u64),
    Report(u64),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    Unauthorized = 3,
    PolicyNotFound = 4,
    PolicyInactive = 5,
    PolicyExpired = 6,
    StaleReport = 7,
    DivergenceTooHigh = 8,
    InvalidAmount = 9,
    InvalidConfig = 10,
}

#[contract]
pub struct DryTriggerVault;

#[contractimpl]
impl DryTriggerVault {
    /// Configura os parâmetros do cofre.
    pub fn init(
        env: Env,
        admin: Address,
        oracle: Address,
        token: Address,
        max_staleness_ms: u64,
    ) -> Result<(), Error> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(Error::AlreadyInitialized);
        }
        if max_staleness_ms == 0 {
            return Err(Error::InvalidConfig);
        }
        admin.require_auth();

        let storage = env.storage().instance();
        storage.set(&DataKey::Admin, &admin);
        storage.set(&DataKey::Oracle, &oracle);
        storage.set(&DataKey::Token, &token);
        storage.set(&DataKey::MaxStalenessMs, &max_staleness_ms);
        storage.set(&DataKey::PolicyCount, &0u64);
        extend_instance_ttl(&env);
        Ok(())
    }

    /// Deposita liquidez para pagamentos no cofre.
    pub fn fund_pool(env: Env, sponsor: Address, amount: i128) -> Result<(), Error> {
        require_initialized(&env)?;
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        sponsor.require_auth();

        let token = get_token(&env);
        let client = token::Client::new(&env, &token);
        client.transfer(&sponsor, &env.current_contract_address(), &amount);
        extend_instance_ttl(&env);
        Ok(())
    }

    /// Abre uma apólice paramétrica ativa.
    pub fn create_policy(
        env: Env,
        farmer: Address,
        lat_e6: i32,
        lon_e6: i32,
        threshold_mm: u32,
        payout_amount: i128,
        max_divergence_mm: u32,
        duration_ms: u64,
    ) -> Result<u64, Error> {
        require_initialized(&env)?;
        if payout_amount <= 0 || duration_ms == 0 {
            return Err(Error::InvalidConfig);
        }
        farmer.require_auth();

        let mut count: u64 = env
            .storage()
            .instance()
            .get(&DataKey::PolicyCount)
            .unwrap_or(0u64);
        count = count.saturating_add(1);

        let now_ms = now_ms(&env);
        let policy = Policy {
            farmer,
            lat_e6,
            lon_e6,
            threshold_mm,
            payout_amount,
            max_divergence_mm,
            duration_ms,
            created_at_ms: now_ms,
            active: true,
            settled: false,
        };

        env.storage().persistent().set(&DataKey::Policy(count), &policy);
        extend_policy_ttl(&env, count);
        env.storage().instance().set(&DataKey::PolicyCount, &count);
        extend_instance_ttl(&env);
        Ok(count)
    }

    /// Aplica as regras do Weather Guard e transfere payout automaticamente se settled_mm < threshold_mm.
    pub fn report_and_settle(
        env: Env,
        oracle: Address,
        policy_id: u64,
        source_a_mm: u32,
        source_b_mm: u32,
        payload_hash: BytesN<32>,
        observed_at_ms: u64,
    ) -> Result<bool, Error> {
        require_initialized(&env)?;

        let configured_oracle: Address = env
            .storage()
            .instance()
            .get(&DataKey::Oracle)
            .ok_or(Error::NotInitialized)?;
        if oracle != configured_oracle {
            return Err(Error::Unauthorized);
        }
        oracle.require_auth();

        let mut policy: Policy = env
            .storage()
            .persistent()
            .get(&DataKey::Policy(policy_id))
            .ok_or(Error::PolicyNotFound)?;

        if !policy.active || policy.settled {
            return Err(Error::PolicyInactive);
        }

        let now = now_ms(&env);
        let policy_end = policy.created_at_ms.saturating_add(policy.duration_ms);
        if now > policy_end {
            return Err(Error::PolicyExpired);
        }

        let max_staleness_ms: u64 = env
            .storage()
            .instance()
            .get(&DataKey::MaxStalenessMs)
            .ok_or(Error::NotInitialized)?;
        let age_ms = now.saturating_sub(observed_at_ms);
        if age_ms > max_staleness_ms {
            return Err(Error::StaleReport);
        }

        let divergence = source_a_mm.abs_diff(source_b_mm);
        if divergence > policy.max_divergence_mm {
            return Err(Error::DivergenceTooHigh);
        }

        let settled_mm = (source_a_mm + source_b_mm) / 2;
        let triggered = settled_mm < policy.threshold_mm;

        if triggered {
            let token = get_token(&env);
            let client = token::Client::new(&env, &token);
            client.transfer(
                &env.current_contract_address(),
                &policy.farmer,
                &policy.payout_amount,
            );
            policy.active = false;
            policy.settled = true;
        }

        let report = WeatherReport {
            source_a_mm,
            source_b_mm,
            settled_mm,
            payload_hash,
            observed_at_ms,
            triggered,
        };

        env.storage()
            .persistent()
            .set(&DataKey::Policy(policy_id), &policy);
        env.storage()
            .persistent()
            .set(&DataKey::Report(policy_id), &report);
        extend_policy_ttl(&env, policy_id);
        extend_instance_ttl(&env);

        Ok(triggered)
    }

    /// Retorna o estado da apólice.
    pub fn get_policy(env: Env, policy_id: u64) -> Result<Policy, Error> {
        require_initialized(&env)?;
        env.storage()
            .persistent()
            .get(&DataKey::Policy(policy_id))
            .ok_or(Error::PolicyNotFound)
    }

    /// Retorna o último relatório do oráculo e o hash do payload.
    pub fn get_report(env: Env, policy_id: u64) -> Result<Option<WeatherReport>, Error> {
        require_initialized(&env)?;
        Ok(env
            .storage()
            .persistent()
            .get(&DataKey::Report(policy_id)))
    }
}

fn require_initialized(env: &Env) -> Result<(), Error> {
    if !env.storage().instance().has(&DataKey::Admin) {
        return Err(Error::NotInitialized);
    }
    Ok(())
}

fn get_token(env: &Env) -> Address {
    env.storage()
        .instance()
        .get(&DataKey::Token)
        .expect("token not configured")
}

fn now_ms(env: &Env) -> u64 {
    env.ledger().timestamp().saturating_mul(1000)
}

fn extend_instance_ttl(env: &Env) {
    // ~60 days threshold / ~120 days extend (ledgers ~5s)
    const THRESHOLD: u32 = 1_036_800;
    const EXTEND_TO: u32 = 2_073_600;
    env.storage().instance().extend_ttl(THRESHOLD, EXTEND_TO);
}

fn extend_policy_ttl(env: &Env, policy_id: u64) {
    const THRESHOLD: u32 = 1_036_800;
    const EXTEND_TO: u32 = 2_073_600;
    let policy_key = DataKey::Policy(policy_id);
    env.storage()
        .persistent()
        .extend_ttl(&policy_key, THRESHOLD, EXTEND_TO);

    let report_key = DataKey::Report(policy_id);
    if env.storage().persistent().has(&report_key) {
        env.storage()
            .persistent()
            .extend_ttl(&report_key, THRESHOLD, EXTEND_TO);
    }
}

#[cfg(test)]
mod test;
