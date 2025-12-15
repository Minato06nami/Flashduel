#!/bin/bash
# ==============================================================================
# FlashDuel Docker Setup Validation Script
# Verifies all prerequisites and configuration before deployment
# ==============================================================================

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Validation results
ERRORS=0
WARNINGS=0

# -----------------------------------------------------------------------------
# Helper Functions
# -----------------------------------------------------------------------------

check_pass() {
    echo -e "${GREEN}✓${NC} $1"
}

check_fail() {
    echo -e "${RED}✗${NC} $1"
    ((ERRORS++))
}

check_warn() {
    echo -e "${YELLOW}⚠${NC} $1"
    ((WARNINGS++))
}

# -----------------------------------------------------------------------------
# Check Docker Installation
# -----------------------------------------------------------------------------

check_docker() {
    echo ""
    echo -e "${CYAN}Checking Docker Installation...${NC}"

    # Docker command available
    if command -v docker &> /dev/null; then
        check_pass "Docker command found"

        # Docker version
        DOCKER_VERSION=$(docker --version | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -1)
        check_pass "Docker version: $DOCKER_VERSION"

        # Docker running
        if docker ps &> /dev/null; then
            check_pass "Docker daemon is running"
        else
            check_fail "Docker daemon is not running. Start Docker Desktop."
        fi

        # Docker Compose
        if docker-compose --version &> /dev/null; then
            COMPOSE_VERSION=$(docker-compose --version | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -1)
            check_pass "Docker Compose version: $COMPOSE_VERSION"
        else
            check_fail "Docker Compose not found"
        fi
    else
        check_fail "Docker not found. Install Docker Desktop."
    fi
}

# -----------------------------------------------------------------------------
# Check System Resources
# -----------------------------------------------------------------------------

check_resources() {
    echo ""
    echo -e "${CYAN}Checking System Resources...${NC}"

    # Available memory
    if command -v free &> /dev/null; then
        TOTAL_MEM=$(free -g | awk '/^Mem:/{print $2}')
        if [ "$TOTAL_MEM" -ge 8 ]; then
            check_pass "Available RAM: ${TOTAL_MEM}GB"
        else
            check_warn "Available RAM: ${TOTAL_MEM}GB (8GB recommended)"
        fi
    elif command -v sysctl &> /dev/null; then
        # macOS
        TOTAL_MEM=$(($(sysctl -n hw.memsize) / 1024 / 1024 / 1024))
        if [ "$TOTAL_MEM" -ge 8 ]; then
            check_pass "Available RAM: ${TOTAL_MEM}GB"
        else
            check_warn "Available RAM: ${TOTAL_MEM}GB (8GB recommended)"
        fi
    fi

    # Disk space
    DISK_FREE=$(df -BG . | awk 'NR==2 {print $4}' | sed 's/G//')
    if [ "$DISK_FREE" -ge 10 ]; then
        check_pass "Free disk space: ${DISK_FREE}GB"
    else
        check_warn "Free disk space: ${DISK_FREE}GB (10GB recommended)"
    fi
}

# -----------------------------------------------------------------------------
# Check Project Files
# -----------------------------------------------------------------------------

check_project_files() {
    echo ""
    echo -e "${CYAN}Checking Project Files...${NC}"

    # Required files
    REQUIRED_FILES=(
        "Dockerfile.backend"
        "Dockerfile.frontend"
        "docker-compose.yml"
        ".dockerignore"
        "frontend/.dockerignore"
        "docker/backend-entrypoint.sh"
        "docker/frontend-entrypoint.sh"
        "run_multichain.bash"
        "DOCKER_QUICKSTART.md"
    )

    for file in "${REQUIRED_FILES[@]}"; do
        if [ -f "$file" ]; then
            check_pass "Found: $file"
        else
            check_fail "Missing: $file"
        fi
    done

    # Executable permissions
    EXECUTABLE_FILES=(
        "docker/backend-entrypoint.sh"
        "docker/frontend-entrypoint.sh"
        "docker/healthcheck.sh"
        "run_multichain.bash"
    )

    for file in "${EXECUTABLE_FILES[@]}"; do
        if [ -f "$file" ]; then
            if [ -x "$file" ]; then
                check_pass "Executable: $file"
            else
                check_warn "Not executable: $file (will be set during build)"
            fi
        fi
    done
}

# -----------------------------------------------------------------------------
# Check Network Connectivity
# -----------------------------------------------------------------------------

check_network() {
    echo ""
    echo -e "${CYAN}Checking Network Connectivity...${NC}"

    # Internet connectivity
    if ping -c 1 8.8.8.8 &> /dev/null; then
        check_pass "Internet connection available"
    else
        check_fail "No internet connection"
    fi

    # Conway testnet faucet
    if curl -sf https://faucet.testnet-conway.linera.net &> /dev/null; then
        check_pass "Conway testnet faucet reachable"
    else
        check_warn "Conway testnet faucet not reachable (may be rate limiting)"
    fi

    # Docker Hub
    if curl -sf https://hub.docker.com &> /dev/null; then
        check_pass "Docker Hub reachable"
    else
        check_warn "Docker Hub not reachable (may affect image pulls)"
    fi
}

# -----------------------------------------------------------------------------
# Check Port Availability
# -----------------------------------------------------------------------------

check_ports() {
    echo ""
    echo -e "${CYAN}Checking Port Availability...${NC}"

    REQUIRED_PORTS=(8080 5173)

    for port in "${REQUIRED_PORTS[@]}"; do
        if lsof -Pi :$port -sTCP:LISTEN -t &> /dev/null || netstat -an | grep -q ":$port.*LISTEN" 2>/dev/null; then
            check_warn "Port $port is in use (may cause conflicts)"
        else
            check_pass "Port $port is available"
        fi
    done
}

# -----------------------------------------------------------------------------
# Validate Docker Compose Configuration
# -----------------------------------------------------------------------------

check_compose_config() {
    echo ""
    echo -e "${CYAN}Validating Docker Compose Configuration...${NC}"

    if [ -f "docker-compose.yml" ]; then
        if docker-compose config &> /dev/null; then
            check_pass "docker-compose.yml is valid"
        else
            check_fail "docker-compose.yml has syntax errors"
            docker-compose config
        fi
    else
        check_fail "docker-compose.yml not found"
    fi
}

# -----------------------------------------------------------------------------
# Check Rust Contracts
# -----------------------------------------------------------------------------

check_contracts() {
    echo ""
    echo -e "${CYAN}Checking Rust Contracts...${NC}"

    CONTRACTS=(battle oracle player bot token)

    for contract in "${CONTRACTS[@]}"; do
        if [ -f "${contract}/Cargo.toml" ]; then
            check_pass "Found: ${contract}/Cargo.toml"
        else
            check_fail "Missing: ${contract}/Cargo.toml"
        fi
    done

    if [ -f "Cargo.toml" ]; then
        check_pass "Found workspace Cargo.toml"
    else
        check_fail "Missing workspace Cargo.toml"
    fi
}

# -----------------------------------------------------------------------------
# Check Frontend
# -----------------------------------------------------------------------------

check_frontend() {
    echo ""
    echo -e "${CYAN}Checking Frontend...${NC}"

    if [ -f "frontend/package.json" ]; then
        check_pass "Found: frontend/package.json"
    else
        check_fail "Missing: frontend/package.json"
    fi

    if [ -d "frontend/src" ]; then
        check_pass "Found: frontend/src directory"
    else
        check_fail "Missing: frontend/src directory"
    fi

    if [ -f "frontend/vite.config.ts" ]; then
        check_pass "Found: frontend/vite.config.ts"
    else
        check_warn "Missing: frontend/vite.config.ts"
    fi
}

# -----------------------------------------------------------------------------
# Summary and Recommendations
# -----------------------------------------------------------------------------

print_summary() {
    echo ""
    echo "=============================================="
    echo -e "${CYAN}Validation Summary${NC}"
    echo "=============================================="
    echo ""

    if [ $ERRORS -eq 0 ] && [ $WARNINGS -eq 0 ]; then
        echo -e "${GREEN}✓ All checks passed!${NC}"
        echo ""
        echo "Your system is ready for FlashDuel deployment."
        echo ""
        echo "Next steps:"
        echo "  1. Run: docker-compose up"
        echo "  2. Wait 2-3 minutes for deployment"
        echo "  3. Open: http://localhost:5173"
        echo ""
    elif [ $ERRORS -eq 0 ]; then
        echo -e "${YELLOW}⚠ Validation passed with $WARNINGS warning(s)${NC}"
        echo ""
        echo "You can proceed with deployment, but review warnings above."
        echo ""
        echo "Next steps:"
        echo "  1. Review warnings"
        echo "  2. Run: docker-compose up"
        echo "  3. Monitor logs for issues"
        echo ""
    else
        echo -e "${RED}✗ Validation failed with $ERRORS error(s) and $WARNINGS warning(s)${NC}"
        echo ""
        echo "Please fix the errors above before deploying."
        echo ""
        echo "Common fixes:"
        echo "  - Install Docker Desktop: https://www.docker.com/products/docker-desktop"
        echo "  - Start Docker daemon"
        echo "  - Free up disk space"
        echo "  - Check file permissions"
        echo ""
    fi

    echo "For help, see:"
    echo "  - DOCKER_QUICKSTART.md"
    echo "  - docker/README.md"
    echo ""
}

# -----------------------------------------------------------------------------
# Main Execution
# -----------------------------------------------------------------------------

main() {
    echo "=============================================="
    echo "  FlashDuel Docker Setup Validation"
    echo "=============================================="

    check_docker
    check_resources
    check_network
    check_ports
    check_project_files
    check_compose_config
    check_contracts
    check_frontend

    print_summary

    exit $ERRORS
}

main
