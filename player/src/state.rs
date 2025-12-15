use linera_sdk::views::{
    linera_views, LogView, RegisterView, RootView, ViewStorageContext,
};

use player::{BattleOutcome, BattleRecord, PlayerStats};

/// Player contract state
#[derive(RootView)]
#[view(context = ViewStorageContext)]
pub struct PlayerState {
    /// Player statistics
    pub stats: RegisterView<PlayerStats>,

    /// Battle history (last 100 battles)
    pub history: LogView<BattleRecord>,
}

#[allow(dead_code)]
impl PlayerState {
    pub async fn record_battle(&mut self, record: BattleRecord) {
        // Update stats
        let mut stats = self.stats.get().clone();
        stats.total_battles += 1;

        // After contract interpretation:
        // ChallengerWins stored in record = "I won"
        // OpponentWins stored in record = "I lost"
        match record.result {
            BattleOutcome::ChallengerWins => {
                // Stored as "I won"
                stats.wins += 1;
                if stats.current_streak >= 0 {
                    stats.current_streak += 1;
                } else {
                    stats.current_streak = 1;
                }
                if stats.current_streak as u64 > stats.best_streak {
                    stats.best_streak = stats.current_streak as u64;
                }
            }
            BattleOutcome::OpponentWins => {
                // Stored as "I lost"
                stats.losses += 1;
                if stats.current_streak <= 0 {
                    stats.current_streak -= 1;
                } else {
                    stats.current_streak = -1;
                }
            }
            BattleOutcome::Draw => {
                stats.draws += 1;
                stats.current_streak = 0;
            }
        }

        stats.total_profit += record.profit;
        self.stats.set(stats);

        // Add to history
        self.history.push(record);
    }

    pub async fn get_recent_battles(&self, limit: usize) -> Vec<BattleRecord> {
        let count = self.history.count();
        let start = if count > limit { count - limit } else { 0 };

        let mut battles = Vec::new();
        for i in start..count {
            if let Ok(Some(battle)) = self.history.get(i).await {
                battles.push(battle);
            }
        }
        battles
    }
}
