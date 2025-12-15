# 🪟 FlashDuel - Windows/WSL Deployment Guide

**Deploy FlashDuel to Conway Testnet from Windows using WSL**

This guide is specifically for Windows users. If you're on macOS or Linux, see [README.md](README.md).

---

## ⚠️ Important: WSL vs PowerShell

**This project MUST run in WSL (Windows Subsystem for Linux), NOT PowerShell.**

Why?
- The `run.bash` deployment script requires a Unix/Linux environment
- Rust compilation to WASM works best in Linux
- Linera CLI is designed for Linux/macOS

Your project files are at:
- **Windows path**: `C:\Users\prate\linera\flashduel`
- **WSL path**: `/mnt/c/Users/prate/linera/flashduel` ← **Use this path in WSL**

---

## 📋 Prerequisites

Before starting, ensure you have:
- [x] Windows 10/11 with WSL 2 installed
- [x] Ubuntu (or another Linux distro) running in WSL
- [x] Node.js installed (check with `node --version` in WSL)

If WSL is not installed, run in PowerShell (as Administrator):
```powershell
wsl --install
```

Then restart your computer and set up Ubuntu.

---

## 🚀 Step 1: Open WSL Terminal

**Option 1: From PowerShell**
```powershell
wsl
```

**Option 2: From Start Menu**
- Search for "Ubuntu" and open it

**Option 3: Windows Terminal**
- Open Windows Terminal
- Click the dropdown arrow (˅) at the top
- Select "Ubuntu" or your WSL distro

You should see a prompt like:
```
username@DESKTOP-XXXXX:~$
```

✅ **You're now in WSL!** All commands below run in this terminal.

---

## 🦀 Step 2: Install Rust in WSL

**Run these commands in WSL terminal (NOT PowerShell):**

```bash
# Download and install Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# When prompted, choose option 1 (default installation)
# This will install Rust to ~/.cargo/
```

**After installation completes:**

```bash
# Load Rust into your current shell
source $HOME/.cargo/env

# Verify installation
rustc --version
# Should show: rustc 1.XX.X (...)

cargo --version
# Should show: cargo 1.XX.X (...)
```

**Add WASM target (required for Linera contracts):**

```bash
rustup target add wasm32-unknown-unknown
```

---

## 🔗 Step 3: Install Linera CLI in WSL

⚠️ **IMPORTANT**: Do NOT run `cargo install linera-sdk` - that's a library, not the CLI tool!

### Method 1: Quick Install (Recommended)

**Easiest and fastest method:**

```bash
# Install Linera CLI using official installer
curl -sSL https://get.linera.io | sh

# Reload environment
source $HOME/.cargo/env

# Verify installation
linera --version
# Should show: linera X.XX.X
```

### Method 2: Install from Source (Advanced)

**For the latest Conway Testnet version:**

```bash
# Install prerequisites
sudo apt-get update
sudo apt-get install -y unzip

# Install Protobuf compiler
curl -LO https://github.com/protocolbuffers/protobuf/releases/download/v21.11/protoc-21.11-linux-x86_64.zip
unzip protoc-21.11-linux-x86_64.zip -d $HOME/.local
export PATH="$HOME/.local/bin:$PATH"

# Clone Linera protocol repository
git clone https://github.com/linera-io/linera-protocol.git
cd linera-protocol

# Checkout Conway Testnet branch
git checkout -t origin/testnet_conway

# Install Linera CLI (contains the linera binary)
cargo install --locked --path linera-service

# This may take 10-15 minutes - wait for it to complete

# Verify installation
linera --version
```

**If you get "command not found: linera":**
```bash
# Reload your shell environment
source $HOME/.cargo/env

# Or add to your shell profile permanently:
echo 'source $HOME/.cargo/env' >> ~/.bashrc
```

---

## 🎯 Step 4: Deploy to Conway Testnet

Navigate to the FlashDuel project:

```bash
cd /mnt/c/Users/prate/linera/flashduel
```

Make the deployment script executable:

```bash
chmod +x run.bash
```

Run the deployment:

```bash
./run.bash
```

### What This Script Does:

1. **Checks prerequisites** (Rust, Cargo, Linera CLI)
2. **Initializes Conway Testnet wallet** at `~/.config/linera/wallet_flashduel.json`
3. **Requests chain from Conway faucet** (gets free testnet tokens)
4. **Builds all 4 contracts to WASM**:
   - `battle_contract.wasm` + `battle_service.wasm`
   - `player_contract.wasm` + `player_service.wasm`
   - `oracle_contract.wasm` + `oracle_service.wasm`
   - `bot_contract.wasm` + `bot_service.wasm`
5. **Deploys contracts to Conway Testnet**
6. **Auto-generates `frontend/.env`** with real chain/app IDs
7. **Starts Linera service** on port 8080

### Expected Output:

```
════════════════════════════════════════════════════════════════
  FlashDuel Wave 6 Deployment to Conway Testnet
════════════════════════════════════════════════════════════════

🔍 Checking prerequisites...
✅ Rust rustc 1.XX.X
✅ Cargo 1.XX.X
✅ Linera linera-sdk X.XX.X

📋 Step 1: Initialize Linera wallet for Conway Testnet
✅ Wallet initialized

💰 Step 2: Request chain from Conway Testnet faucet
✅ Chain ID: a1b2c3d4e5f6...
✅ Owner: 1234567890abcdef...

🔨 Step 3: Build all contracts to WASM
  Compiling battle v0.1.0
  Compiling player v0.1.0
  Compiling oracle v0.1.0
  Compiling bot v0.1.0
  ✓ battle contract built
  ✓ player contract built
  ✓ oracle contract built
  ✓ bot contract built

🚀 Step 4: Deploy contracts to Conway Testnet
  ✅ Battle App ID: abc123...
  ✅ Player App ID: def456...
  ✅ Oracle App ID: ghi789...
  ✅ Bot App ID: jkl012...

💾 Step 5: Generate frontend configuration
✅ frontend/.env created

🌐 Step 6: Start Linera service
Linera GraphQL service running on http://localhost:8080
```

**Keep this terminal running!** The Linera service needs to stay active.

---

## 📡 Step 5: Start Price Feed

**Open a NEW WSL terminal** (keep the previous one running):

```bash
cd /mnt/c/Users/prate/linera/flashduel

# Run price feed script
node scripts/price_feed.js
```

### Expected Output:

```
════════════════════════════════════════════════════════════════
  FlashDuel Oracle Price Feed
════════════════════════════════════════════════════════════════
Oracle Endpoint: http://localhost:8080/chains/.../applications/...
Update Interval: 2000ms
Source: CoinGecko API
────────────────────────────────────────────────────────────────
Starting price feed... Press Ctrl+C to stop

[2025-01-XX] #1 BTC/USD: $95,432.50 (9543250 cents) ✓
[2025-01-XX] #2 BTC/USD: $95,445.20 (9544520 cents) ✓
[2025-01-XX] #3 BTC/USD: $95,438.80 (9543880 cents) ✓
```

This fetches real BTC prices from CoinGecko and submits them to the oracle contract every 2 seconds.

**Keep this terminal running!**

---

## 🎨 Step 6: Start Frontend

**Open a NEW terminal** (WSL or PowerShell - frontend works in both):

### Option A: In WSL
```bash
cd /mnt/c/Users/prate/linera/flashduel/frontend
npm install
npm run dev
```

### Option B: In PowerShell
```powershell
cd C:\Users\prate\linera\flashduel\frontend
npm install
npm run dev
```

### Expected Output:

```
  VITE v7.x.x  ready in XXX ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: use --host to expose
  ➜  press h + enter to show help
```

**Open in browser**: http://localhost:5173

---

## ✅ Step 7: Verify Conway Testnet Connection

### Check 1: Frontend Configuration

Open `frontend/.env`:
```bash
# In WSL:
cat /mnt/c/Users/prate/linera/flashduel/frontend/.env

# In PowerShell:
type C:\Users\prate\linera\flashduel\frontend\.env
```

You should see:
```env
VITE_CHAIN_ID=a1b2c3d4e5f6789... (64 hex characters)
VITE_OWNER=1234567890abcdef...
VITE_BATTLE_APP_ID=abc123def456... (64 hex characters)
VITE_PLAYER_APP_ID=def456ghi789... (64 hex characters)
VITE_ORACLE_APP_ID=ghi789jkl012... (64 hex characters)
VITE_BOT_APP_ID=jkl012mno345... (64 hex characters)
VITE_SERVICE_URL=http://localhost:8080
```

✅ **All IDs should be 64-character hexadecimal strings**

### Check 2: Frontend Loading

Open http://localhost:5173 in your browser.

You should see:
- ✅ FlashDuel header and UI (no configuration errors)
- ✅ Battle tab with "Ready to Battle?" screen
- ✅ Difficulty selection (Easy/Medium/Hard Bot)
- ✅ Prediction selection (UP/DOWN)
- ✅ Stake slider

❌ If you see "Configuration Error" screen:
- Run `./run.bash` again to regenerate `.env`
- Restart the frontend dev server

### Check 3: Linera Service Logs

In the terminal where `./run.bash` is running, you should see GraphQL requests:

```
POST /chains/a1b2.../applications/abc123.../graphql
POST /chains/a1b2.../applications/def456.../graphql
```

✅ **These are the frontend querying the Conway Testnet contracts**

### Check 4: Create a Test Battle

1. Go to http://localhost:5173
2. Select "Easy Bot"
3. Choose "UP" prediction
4. Set stake to 100
5. Click "Start Battle"

You should see:
- ✅ Battle creation request in browser console
- ✅ GraphQL mutation logged in Linera service terminal
- ✅ Battle state updated (countdown starts)

---

## 🎯 You're Deployed to Conway Testnet!

Your FlashDuel project is now:
- ✅ Running on real Conway Testnet (not local mock)
- ✅ Using actual chain IDs from Conway faucet
- ✅ Deploying real contracts to Conway Testnet
- ✅ Accepting live price feeds from CoinGecko
- ✅ Creating battles on-chain

**This fixes the "doesn't appear to connect to Testnet Conway" issue that caused the Yellow rating!**

---

## 🐛 Troubleshooting

### "nothing to install in linera-sdk, because it has no binaries"

**Problem**: You ran `cargo install linera-sdk` which is incorrect. `linera-sdk` is a library crate, not the CLI binary.

**Solution**:
Use the correct installation method:

**Method 1 (Easiest):**
```bash
curl -sSL https://get.linera.io | sh
source $HOME/.cargo/env
linera --version
```

**Method 2 (From Source):**
```bash
git clone https://github.com/linera-io/linera-protocol.git
cd linera-protocol
git checkout -t origin/testnet_conway
cargo install --locked --path linera-service
```

### "command not found: cargo"

**Problem**: Running commands in PowerShell instead of WSL.

**Solution**:
1. Type `wsl` in PowerShell to enter WSL
2. Run all Rust/Linera commands in WSL terminal

### "command not found: linera"

**Problem**: Rust environment not loaded.

**Solution**:
```bash
source $HOME/.cargo/env
# Or restart WSL terminal
```

### "Configuration Error" in Frontend

**Problem**: `frontend/.env` doesn't exist or has invalid values.

**Solution**:
```bash
cd /mnt/c/Users/prate/linera/flashduel
./run.bash
```

This will regenerate `.env` with correct Conway Testnet IDs.

### Build Errors (Rust Compilation)

**Problem**: Outdated Rust version or missing target.

**Solution**:
```bash
# Update Rust
rustup update

# Verify WASM target is installed
rustup target add wasm32-unknown-unknown

# Check Rust version (should be 1.80+)
rustc --version
```

### Port 8080 Already in Use

**Problem**: Another process is using port 8080.

**Solution**:
```bash
# Find and kill process on port 8080
lsof -i :8080
kill -9 <PID>

# Or change port in run.bash:
# linera service --port 8081
```

Then update `frontend/.env`:
```env
VITE_SERVICE_URL=http://localhost:8081
```

### Price Feed Connection Errors

**Problem**: Oracle endpoint not found or price feed can't connect.

**Solution**:
1. Ensure Linera service is running (from `./run.bash`)
2. Verify `frontend/.env` has correct ORACLE_APP_ID
3. Check price feed is reading from correct endpoint:
   ```bash
   # Should show oracle endpoint
   cat frontend/.env | grep ORACLE
   ```

---

## 📊 Three Terminals Summary

When everything is running, you should have 3 terminals:

### Terminal 1 (WSL): Linera Service
```bash
cd /mnt/c/Users/prate/linera/flashduel
./run.bash
# Keep running - shows GraphQL logs
```

### Terminal 2 (WSL): Price Feed
```bash
cd /mnt/c/Users/prate/linera/flashduel
node scripts/price_feed.js
# Keep running - shows BTC price updates every 2s
```

### Terminal 3 (WSL or PowerShell): Frontend
```bash
cd /mnt/c/Users/prate/linera/flashduel/frontend
npm run dev
# Keep running - serves frontend on port 5173
```

**Browser**: http://localhost:5173

---

## 🎉 Next Steps

Once deployed:

1. **Test Battle Flow**
   - Create a battle against Easy Bot
   - Watch 60-second countdown
   - Verify battle resolves with winner

2. **Check Stats Panel**
   - View your player statistics
   - Confirm wins/losses are tracked

3. **Review History**
   - See battle history
   - Verify timestamps and results

4. **Record Demo**
   - Screen record a full battle (60 seconds)
   - Show Conway Testnet connection
   - Demonstrate real-time price updates

5. **Submit to Buildathon**
   - Include Conway Testnet chain ID
   - Show `.env` with real app IDs
   - Provide demo video link

---

## 🔗 Helpful Links

- **Conway Testnet Faucet**: https://faucet.testnet-conway.linera.net
- **Linera Documentation**: https://docs.linera.io
- **Wave 6 Buildathon**: https://linera.io/buildathon
- **Rust Installation**: https://rustup.rs
- **WSL Documentation**: https://docs.microsoft.com/en-us/windows/wsl/

---

**Built for Linera Wave 6 Real-Time Markets Buildathon**

*60 seconds. One prediction. Winner takes all.* ⚔️
