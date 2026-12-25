#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Env,
    String, Vec,
};

const MAX_FEE_BPS: u32 = 1_000; // 10% hard cap
const BPS_DENOMINATOR: i128 = 10_000;
const MAX_PAGE_LIMIT: u32 = 50;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum MarketplaceError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    InvalidFeeBps = 3,
    EmptyField = 4,
    PromptNotFound = 5,
    Unauthorized = 6,
    InvalidPrice = 7,
    NotListed = 8,
    CannotBuyOwnPrompt = 9,
    MissingAsset = 10,
    CannotUpdateListedPrompt = 11,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MarketplaceConfig {
    pub admin: Address,
    pub fee_collector: Address,
    pub fee_bps: u32,
    pub prompt_count: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PromptRecord {
    pub id: u64,
    pub creator: Address,
    pub owner: Address,
    pub metadata_uri: String,
    pub title: String,
    pub category: String,
    pub price_stroops: i128,
    pub asset: Option<Address>,
    pub listed: bool,
    pub sales_count: u32,
    pub version: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PromptRevision {
    pub version: u32,
    pub metadata_uri: String,
    pub title: String,
    pub category: String,
    pub updated_at: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PromptCreatedEvent {
    #[topic]
    pub prompt_id: u64,
    pub creator: Address,
    pub title: String,
    pub category: String,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PromptListedEvent {
    #[topic]
    pub prompt_id: u64,
    pub seller: Address,
    pub price_stroops: i128,
    pub asset: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PromptUnlistedEvent {
    #[topic]
    pub prompt_id: u64,
    pub owner: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PromptSoldEvent {
    #[topic]
    pub prompt_id: u64,
    pub seller: Address,
    pub buyer: Address,
    pub price_stroops: i128,
    pub platform_fee_stroops: i128,
    pub asset: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PromptUpdatedEvent {
    #[topic]
    pub prompt_id: u64,
    pub owner: Address,
    pub version: u32,
    pub metadata_uri: String,
    pub title: String,
    pub category: String,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Config,
    Prompt(u64),
    PromptRevisions(u64),
}

#[contract]
pub struct PromptMarketplaceContract;

#[contractimpl]
impl PromptMarketplaceContract {
    /// Initialize the LumenPrompt marketplace with an admin, fee collector, and fee in basis points
    /// (e.g. `100` = 1.00%).
    pub fn initialize(
        env: Env,
        admin: Address,
        fee_collector: Address,
        fee_bps: u32,
    ) -> Result<(), MarketplaceError> {
        if env.storage().instance().has(&DataKey::Config) {
            return Err(MarketplaceError::AlreadyInitialized);
        }
        if fee_bps > MAX_FEE_BPS {
            return Err(MarketplaceError::InvalidFeeBps);
        }

        admin.require_auth();

        let config = MarketplaceConfig {
            admin,
            fee_collector,
            fee_bps,
            prompt_count: 0,
        };
        env.storage().instance().set(&DataKey::Config, &config);
        Ok(())
    }

    /// Update the platform fee collector and fee basis points (admin only).
    pub fn set_fee(
        env: Env,
        admin: Address,
        fee_collector: Address,
        fee_bps: u32,
    ) -> Result<(), MarketplaceError> {
        if fee_bps > MAX_FEE_BPS {
            return Err(MarketplaceError::InvalidFeeBps);
        }

        let mut config = Self::read_config(&env)?;
        if config.admin != admin {
            return Err(MarketplaceError::Unauthorized);
        }
        admin.require_auth();

        config.fee_collector = fee_collector;
        config.fee_bps = fee_bps;
        env.storage().instance().set(&DataKey::Config, &config);
        Ok(())
    }

    /// Return current marketplace configuration and total prompt count.
    pub fn get_config(env: Env) -> Result<MarketplaceConfig, MarketplaceError> {
        Self::read_config(&env)
    }

    /// Mint/register a new AI prompt on Soroban and return its unique sequential prompt ID.
    pub fn create_prompt(
        env: Env,
        creator: Address,
        metadata_uri: String,
        title: String,
        category: String,
    ) -> Result<u64, MarketplaceError> {
        creator.require_auth();

        if metadata_uri.len() == 0 || title.len() == 0 || category.len() == 0 {
            return Err(MarketplaceError::EmptyField);
        }

        let mut config = Self::read_config(&env)?;
        let prompt_id = config.prompt_count + 1;
        config.prompt_count = prompt_id;
        env.storage().instance().set(&DataKey::Config, &config);

        let record = PromptRecord {
            id: prompt_id,
            creator: creator.clone(),
            owner: creator.clone(),
            metadata_uri: metadata_uri.clone(),
            title: title.clone(),
            category: category.clone(),
            price_stroops: 0,
            asset: None,
            listed: false,
            sales_count: 0,
            version: 1,
        };

        env.storage()
            .persistent()
            .set(&DataKey::Prompt(prompt_id), &record);
        Self::append_revision(&env, prompt_id, 1, metadata_uri, title.clone(), category.clone());

        PromptCreatedEvent {
            prompt_id,
            creator,
            title,
            category,
        }
        .publish(&env);

        Ok(prompt_id)
    }

    /// Update an owned, unlisted prompt's metadata and increment its version.
    pub fn update_prompt(
        env: Env,
        owner: Address,
        prompt_id: u64,
        metadata_uri: String,
        title: String,
        category: String,
    ) -> Result<u32, MarketplaceError> {
        owner.require_auth();
        if metadata_uri.len() == 0 || title.len() == 0 || category.len() == 0 {
            return Err(MarketplaceError::EmptyField);
        }

        let mut prompt = Self::read_prompt(&env, prompt_id)?;
        if prompt.owner != owner {
            return Err(MarketplaceError::Unauthorized);
        }
        if prompt.listed {
            return Err(MarketplaceError::CannotUpdateListedPrompt);
        }

        let next_version = prompt.version.saturating_add(1);
        prompt.metadata_uri = metadata_uri.clone();
        prompt.title = title.clone();
        prompt.category = category.clone();
        prompt.version = next_version;
        env.storage()
            .persistent()
            .set(&DataKey::Prompt(prompt_id), &prompt);
        Self::append_revision(
            &env,
            prompt_id,
            next_version,
            metadata_uri.clone(),
            title.clone(),
            category.clone(),
        );

        PromptUpdatedEvent {
            prompt_id,
            owner,
            version: next_version,
            metadata_uri,
            title,
            category,
        }
        .publish(&env);

        Ok(next_version)
    }

    /// List an owned prompt for sale at `price_stroops` denominated in a SEP-41 `asset`
    /// (such as the native XLM Stellar Asset Contract or USDC on Stellar).
    pub fn list_prompt(
        env: Env,
        creator: Address,
        prompt_id: u64,
        price_stroops: i128,
        asset: Address,
    ) -> Result<(), MarketplaceError> {
        creator.require_auth();

        if price_stroops <= 0 {
            return Err(MarketplaceError::InvalidPrice);
        }

        let mut prompt = Self::read_prompt(&env, prompt_id)?;
        if prompt.owner != creator {
            return Err(MarketplaceError::Unauthorized);
        }

        prompt.price_stroops = price_stroops;
        prompt.asset = Some(asset.clone());
        prompt.listed = true;

        env.storage()
            .persistent()
            .set(&DataKey::Prompt(prompt_id), &prompt);

        PromptListedEvent {
            prompt_id,
            seller: creator,
            price_stroops,
            asset,
        }
        .publish(&env);

        Ok(())
    }

    /// Remove an owned prompt from active marketplace listing.
    pub fn unlist_prompt(
        env: Env,
        owner: Address,
        prompt_id: u64,
    ) -> Result<(), MarketplaceError> {
        owner.require_auth();

        let mut prompt = Self::read_prompt(&env, prompt_id)?;
        if prompt.owner != owner {
            return Err(MarketplaceError::Unauthorized);
        }

        prompt.listed = false;
        env.storage()
            .persistent()
            .set(&DataKey::Prompt(prompt_id), &prompt);

        PromptUnlistedEvent { prompt_id, owner }.publish(&env);

        Ok(())
    }

    /// Purchase a listed prompt. Atomically settles payment via the SEP-41 token client,
    /// splitting the configurable platform fee (default 1%) to `fee_collector` and the
    /// remainder (99%) to the seller, then transfers ownership to `buyer` and emits an event.
    pub fn buy_prompt(
        env: Env,
        buyer: Address,
        prompt_id: u64,
    ) -> Result<(), MarketplaceError> {
        buyer.require_auth();

        let config = Self::read_config(&env)?;
        let mut prompt = Self::read_prompt(&env, prompt_id)?;

        if !prompt.listed {
            return Err(MarketplaceError::NotListed);
        }
        if prompt.owner == buyer {
            return Err(MarketplaceError::CannotBuyOwnPrompt);
        }
        if prompt.price_stroops <= 0 {
            return Err(MarketplaceError::InvalidPrice);
        }

        let asset = prompt.asset.clone().ok_or(MarketplaceError::MissingAsset)?;
        let seller = prompt.owner.clone();
        let price = prompt.price_stroops;
        let platform_fee = (price * i128::from(config.fee_bps)) / BPS_DENOMINATOR;
        let seller_payout = price - platform_fee;

        let token_client = token::Client::new(&env, &asset);
        if seller_payout > 0 {
            token_client.transfer(&buyer, &seller, &seller_payout);
        }
        if platform_fee > 0 {
            token_client.transfer(&buyer, &config.fee_collector, &platform_fee);
        }

        prompt.owner = buyer.clone();
        prompt.listed = false;
        prompt.sales_count += 1;

        env.storage()
            .persistent()
            .set(&DataKey::Prompt(prompt_id), &prompt);

        PromptSoldEvent {
            prompt_id,
            seller,
            buyer,
            price_stroops: price,
            platform_fee_stroops: platform_fee,
            asset,
        }
        .publish(&env);

        Ok(())
    }

    /// Fetch a single prompt record by ID.
    pub fn get_prompt(env: Env, prompt_id: u64) -> Result<PromptRecord, MarketplaceError> {
        Self::read_prompt(&env, prompt_id)
    }

    /// Paginate through prompts starting at `start` (1-indexed; `0` is treated as `1`)
    /// up to `limit` items (capped at 50 per call).
    pub fn list_prompts(env: Env, start: u64, limit: u32) -> Vec<PromptRecord> {
        let mut results = Vec::new(&env);
        let config = match Self::read_config(&env) {
            Ok(c) => c,
            Err(_) => return results,
        };

        if config.prompt_count == 0 || limit == 0 {
            return results;
        }

        let first = if start == 0 { 1 } else { start };
        if first > config.prompt_count {
            return results;
        }

        let capped_limit = if limit > MAX_PAGE_LIMIT {
            MAX_PAGE_LIMIT
        } else {
            limit
        };
        let end = first
            .saturating_add(u64::from(capped_limit) - 1)
            .min(config.prompt_count);

        for id in first..=end {
            if let Some(prompt) = env.storage().persistent().get(&DataKey::Prompt(id)) {
                results.push_back(prompt);
            }
        }

        results
    }

    /// Fetch the ordered revision history for a prompt by ID.
    pub fn get_prompt_revisions(
        env: Env,
        prompt_id: u64,
    ) -> Result<Vec<PromptRevision>, MarketplaceError> {
        let _ = Self::read_prompt(&env, prompt_id)?;
        Ok(env
            .storage()
            .persistent()
            .get(&DataKey::PromptRevisions(prompt_id))
            .unwrap_or_else(|| Vec::new(&env)))
    }

    fn read_config(env: &Env) -> Result<MarketplaceConfig, MarketplaceError> {
        env.storage()
            .instance()
            .get(&DataKey::Config)
            .ok_or(MarketplaceError::NotInitialized)
    }

    fn read_prompt(env: &Env, prompt_id: u64) -> Result<PromptRecord, MarketplaceError> {
        env.storage()
            .persistent()
            .get(&DataKey::Prompt(prompt_id))
            .ok_or(MarketplaceError::PromptNotFound)
    }

    fn append_revision(
        env: &Env,
        prompt_id: u64,
        version: u32,
        metadata_uri: String,
        title: String,
        category: String,
    ) {
        let key = DataKey::PromptRevisions(prompt_id);
        let mut history: Vec<PromptRevision> = env
            .storage()
            .persistent()
            .get(&key)
            .unwrap_or_else(|| Vec::new(env));
        history.push_back(PromptRevision {
            version,
            metadata_uri,
            title,
            category,
            updated_at: env.ledger().timestamp(),
        });
        env.storage().persistent().set(&key, &history);
    }
}

#[cfg(test)]
mod test;
