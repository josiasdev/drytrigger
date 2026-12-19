#![cfg(test)]

extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token, Address, BytesN, Env,
};

fn setup<'a>(
    env: &Env,
    max_staleness_ms: u64,
) -> (
    DryTriggerVaultClient<'a>,
    Address, // admin
    Address, // oracle
    Address, // farmer
    token::Client<'a>,
    token::StellarAssetClient<'a>,
) {
    env.mock_all_auths();
    env.ledger().with_mut(|li| {
        li.timestamp = 1_700_000_000; // fixed timestamp (seconds)
    });

    let admin = Address::generate(env);
    let oracle = Address::generate(env);
    let farmer = Address::generate(env);

    let token_admin = Address::generate(env);
    let token_contract = env.register_stellar_asset_contract_v2(token_admin.clone());
    let token_id = token_contract.address();
    let token_client = token::Client::new(env, &token_id);
    let token_admin_client = token::StellarAssetClient::new(env, &token_id);

    let contract_id = env.register(DryTriggerVault, ());
    let client = DryTriggerVaultClient::new(env, &contract_id);

    client.init(&admin, &oracle, &token_id, &max_staleness_ms);

    // Fund sponsor and pool
    let sponsor = Address::generate(env);
    token_admin_client.mint(&sponsor, &10_000);
    client.fund_pool(&sponsor, &10_000);

    (client, admin, oracle, farmer, token_client, token_admin_client)
}

fn payload_hash(env: &Env, seed: u8) -> BytesN<32> {
    BytesN::from_array(env, &[seed; 32])
}

#[test]
fn test_payout_on_drought() {
    let env = Env::default();
    let (client, _admin, oracle, farmer, token_client, _token_admin) = setup(&env, 3_600_000);

    let policy_id = client.create_policy(
        &farmer,
        &-4_376_000i32,  // Aracoiaba-CE lat_e6 approx
        &-38_810_000i32, // lon_e6 approx
        &50u32,          // threshold_mm
        &1_000i128,      // payout_amount
        &10u32,          // max_divergence_mm
        &86_400_000u64,  // duration 24h
    );

    let observed_at_ms = 1_700_000_000u64 * 1000;
    let triggered = client.report_and_settle(
        &oracle,
        &policy_id,
        &12u32, // source_a_mm (Open-Meteo)
        &16u32, // source_b_mm (NASA POWER) -> settled 14 < 50
        &payload_hash(&env, 1),
        &observed_at_ms,
    );

    assert!(triggered);
    assert_eq!(token_client.balance(&farmer), 1_000);

    let policy = client.get_policy(&policy_id);
    assert!(!policy.active);
    assert!(policy.settled);

    let report = client.get_report(&policy_id).unwrap();
    assert_eq!(report.source_a_mm, 12);
    assert_eq!(report.source_b_mm, 16);
    assert_eq!(report.settled_mm, 14);
    assert!(report.triggered);
}

#[test]
fn test_no_payout_when_rain_above_threshold() {
    let env = Env::default();
    let (client, _admin, oracle, farmer, token_client, _token_admin) = setup(&env, 3_600_000);

    let policy_id = client.create_policy(
        &farmer,
        &-4_970_000i32,  // Quixadá-CE approx
        &-39_010_000i32, // lon_e6 approx
        &20u32,          // threshold_mm
        &1_000i128,
        &10u32,
        &86_400_000u64,
    );

    let observed_at_ms = 1_700_000_000u64 * 1000;
    let triggered = client.report_and_settle(
        &oracle,
        &policy_id,
        &80u32, // source_a_mm
        &90u32, // source_b_mm -> settled 85 >= 20
        &payload_hash(&env, 2),
        &observed_at_ms,
    );

    assert!(!triggered);
    assert_eq!(token_client.balance(&farmer), 0);

    let policy = client.get_policy(&policy_id);
    assert!(policy.active);
    assert!(!policy.settled);

    let report = client.get_report(&policy_id).unwrap();
    assert_eq!(report.settled_mm, 85);
    assert!(!report.triggered);
}

#[test]
fn test_blocks_divergent_sources() {
    let env = Env::default();
    let (client, _admin, oracle, farmer, token_client, _token_admin) = setup(&env, 3_600_000);

    let policy_id = client.create_policy(
        &farmer,
        &-9_390_000i32,  // Petrolina-PE approx
        &-40_500_000i32, // lon_e6 approx
        &30u32,
        &1_000i128,
        &5u32, // max_divergence_mm (strict)
        &86_400_000u64,
    );

    let observed_at_ms = 1_700_000_000u64 * 1000;
    let res = client.try_report_and_settle(
        &oracle,
        &policy_id,
        &10u32,  // source_a_mm
        &40u32,  // source_b_mm -> divergence 30 > 5
        &payload_hash(&env, 3),
        &observed_at_ms,
    );

    assert_eq!(res, Err(Ok(Error::DivergenceTooHigh)));
    assert_eq!(token_client.balance(&farmer), 0);

    let policy = client.get_policy(&policy_id);
    assert!(policy.active);
    assert!(!policy.settled);
    assert!(client.get_report(&policy_id).is_none());
}

#[test]
fn test_blocks_stale_report() {
    let env = Env::default();
    let (client, _admin, oracle, farmer, token_client, _token_admin) = setup(&env, 3_600_000); // 1h

    let policy_id = client.create_policy(
        &farmer,
        &-4_376_000i32,
        &-38_810_000i32,
        &50u32,
        &1_000i128,
        &10u32,
        &86_400_000u64,
    );

    // observed 2 hours ago, max staleness is 1 hour
    let stale_observed_at_ms = (1_700_000_000u64 - 7_200) * 1000;
    let res = client.try_report_and_settle(
        &oracle,
        &policy_id,
        &5u32,
        &6u32,
        &payload_hash(&env, 4),
        &stale_observed_at_ms,
    );

    assert_eq!(res, Err(Ok(Error::StaleReport)));
    assert_eq!(token_client.balance(&farmer), 0);

    let policy = client.get_policy(&policy_id);
    assert!(policy.active);
    assert!(!policy.settled);
    assert!(client.get_report(&policy_id).is_none());
}
