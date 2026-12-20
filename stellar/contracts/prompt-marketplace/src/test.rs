#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Events},
    token::{Client as TokenClient, StellarAssetClient},
    Env, String,
};

fn setup_marketplace<'a>() -> (
    Env,
    PromptMarketplaceContractClient<'a>,
    Address,
    Address,
    Address,
) {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register(PromptMarketplaceContract, ());
    let client = PromptMarketplaceContractClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let fee_collector = Address::generate(&env);
    client.initialize(&admin, &fee_collector, &100); // 1% fee

    let token_admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(token_admin);
    let asset_id = sac.address();

    (env, client, admin, fee_collector, asset_id)
}

#[test]
fn test_initialize_and_config() {
    let (_env, client, admin, fee_collector, _asset) = setup_marketplace();
    let cfg = client.get_config();
    assert_eq!(cfg.admin, admin);
    assert_eq!(cfg.fee_collector, fee_collector);
    assert_eq!(cfg.fee_bps, 100);
    assert_eq!(cfg.prompt_count, 0);

    // Re-initialization should fail
    let res = client.try_initialize(&admin, &fee_collector, &100);
    assert!(res.is_err());
}

#[test]
fn test_create_get_and_list_prompts() {
    let (env, client, _admin, _fee_collector, _asset) = setup_marketplace();
    let creator = Address::generate(&env);

    let id1 = client.create_prompt(
        &creator,
        &String::from_str(&env, "ipfs://QmPrompt1"),
        &String::from_str(&env, "Rust Soroban Auditor"),
        &String::from_str(&env, "Programming"),
    );
    let id2 = client.create_prompt(
        &creator,
        &String::from_str(&env, "ipfs://QmPrompt2"),
        &String::from_str(&env, "Stellar Growth Copy"),
        &String::from_str(&env, "Marketing"),
    );
    let id3 = client.create_prompt(
        &creator,
        &String::from_str(&env, "ipfs://QmPrompt3"),
        &String::from_str(&env, "Sci-Fi Worldbuilder"),
        &String::from_str(&env, "Creative Writing"),
    );

    assert_eq!(id1, 1);
    assert_eq!(id2, 2);
    assert_eq!(id3, 3);

    let p1 = client.get_prompt(&1);
    assert_eq!(p1.creator, creator);
    assert_eq!(p1.owner, creator);
    assert_eq!(p1.title, String::from_str(&env, "Rust Soroban Auditor"));
    assert!(!p1.listed);
    assert_eq!(p1.sales_count, 0);

    // Pagination checks
    let page1 = client.list_prompts(&1, &2);
    assert_eq!(page1.len(), 2);
    assert_eq!(page1.get(0).unwrap().id, 1);
    assert_eq!(page1.get(1).unwrap().id, 2);

    let page2 = client.list_prompts(&3, &10);
    assert_eq!(page2.len(), 1);
    assert_eq!(page2.get(0).unwrap().id, 3);

    // Out-of-range start returns empty
    let empty = client.list_prompts(&99, &10);
    assert_eq!(empty.len(), 0);
}

#[test]
fn test_list_and_buy_prompt_splits_1_percent_fee() {
    let (env, client, _admin, fee_collector, asset_id) = setup_marketplace();
    let creator = Address::generate(&env);
    let buyer = Address::generate(&env);

    // Mint 100 XLM (1_000_000_000 stroops) to buyer
    let sac_admin = StellarAssetClient::new(&env, &asset_id);
    let token_client = TokenClient::new(&env, &asset_id);
    sac_admin.mint(&buyer, &1_000_000_000);

    let prompt_id = client.create_prompt(
        &creator,
        &String::from_str(&env, "ipfs://QmStellarPrompt"),
        &String::from_str(&env, "DeFi Strategy Synthesizer"),
        &String::from_str(&env, "Programming"),
    );

    // List for 50 XLM (500_000_000 stroops)
    let price_stroops: i128 = 500_000_000;
    client.list_prompt(&creator, &prompt_id, &price_stroops, &asset_id);

    let listed = client.get_prompt(&prompt_id);
    assert!(listed.listed);
    assert_eq!(listed.price_stroops, price_stroops);
    assert_eq!(listed.asset, Some(asset_id.clone()));

    // Buy prompt and verify events emitted (token transfers + PromptSoldEvent)
    client.buy_prompt(&buyer, &prompt_id);
    assert!(!env.events().all().is_empty());

    // Verify 99% to creator (495_000_000 stroops) and 1% to fee_collector (5_000_000 stroops)
    assert_eq!(token_client.balance(&creator), 495_000_000);
    assert_eq!(token_client.balance(&fee_collector), 5_000_000);
    assert_eq!(token_client.balance(&buyer), 500_000_000);

    // Verify ownership transferred and prompt unlisted
    let sold = client.get_prompt(&prompt_id);
    assert_eq!(sold.owner, buyer);
    assert_eq!(sold.creator, creator);
    assert!(!sold.listed);
    assert_eq!(sold.sales_count, 1);
}

#[test]
fn test_secondary_resale_and_fee_update() {
    let (env, client, admin, _old_collector, asset_id) = setup_marketplace();
    let creator = Address::generate(&env);
    let buyer1 = Address::generate(&env);
    let buyer2 = Address::generate(&env);
    let new_collector = Address::generate(&env);

    let sac_admin = StellarAssetClient::new(&env, &asset_id);
    let token_client = TokenClient::new(&env, &asset_id);
    sac_admin.mint(&buyer1, &200_000_000);
    sac_admin.mint(&buyer2, &500_000_000);

    let prompt_id = client.create_prompt(
        &creator,
        &String::from_str(&env, "ipfs://QmResale"),
        &String::from_str(&env, "Visual Storyboard"),
        &String::from_str(&env, "Creative Writing"),
    );

    client.list_prompt(&creator, &prompt_id, &100_000_000, &asset_id);
    client.buy_prompt(&buyer1, &prompt_id);

    // Admin updates fee to 2.5% (250 bps) with a new collector
    client.set_fee(&admin, &new_collector, &250);

    // New owner (buyer1) relists for 200_000_000 stroops
    client.list_prompt(&buyer1, &prompt_id, &200_000_000, &asset_id);
    client.buy_prompt(&buyer2, &prompt_id);

    // 2.5% of 200_000_000 = 5_000_000; 97.5% = 195_000_000
    assert_eq!(token_client.balance(&new_collector), 5_000_000);
    assert_eq!(token_client.balance(&buyer1), 100_000_000 + 195_000_000);
    assert_eq!(client.get_prompt(&prompt_id).owner, buyer2);
    assert_eq!(client.get_prompt(&prompt_id).sales_count, 2);
}

#[test]
fn test_error_conditions() {
    let (env, client, _admin, _fee_collector, asset_id) = setup_marketplace();
    let creator = Address::generate(&env);
    let stranger = Address::generate(&env);

    // Empty fields rejected
    assert!(client
        .try_create_prompt(
            &creator,
            &String::from_str(&env, ""),
            &String::from_str(&env, "Title"),
            &String::from_str(&env, "Other"),
        )
        .is_err());

    let id = client.create_prompt(
        &creator,
        &String::from_str(&env, "ipfs://QmValid"),
        &String::from_str(&env, "Valid Prompt"),
        &String::from_str(&env, "Other"),
    );

    // Buying unlisted prompt fails
    assert!(client.try_buy_prompt(&stranger, &id).is_err());

    // Non-owner cannot list
    assert!(client
        .try_list_prompt(&stranger, &id, &10_000_000, &asset_id)
        .is_err());

    // Zero or negative price rejected
    assert!(client
        .try_list_prompt(&creator, &id, &0, &asset_id)
        .is_err());

    // List properly, then self-buy must fail
    client.list_prompt(&creator, &id, &10_000_000, &asset_id);
    assert!(client.try_buy_prompt(&creator, &id).is_err());

    // Unlist works and prevents subsequent buy
    client.unlist_prompt(&creator, &id);
    assert!(client.try_buy_prompt(&stranger, &id).is_err());
}
