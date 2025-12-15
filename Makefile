# ==============================================================================
# FlashDuel Makefile - Docker Infrastructure Management
# ==============================================================================

.PHONY: help build up down logs restart clean reset health test

# Default target
.DEFAULT_GOAL := help

# Colors for output
COLOR_RESET   := \033[0m
COLOR_INFO    := \033[36m
COLOR_SUCCESS := \033[32m
COLOR_WARNING := \033[33m
COLOR_ERROR   := \033[31m

# Docker Compose command
DOCKER_COMPOSE := docker-compose

# ==============================================================================
# Help Target
# ==============================================================================

help: ## Show this help message
	@echo "$(COLOR_INFO)FlashDuel Docker Infrastructure$(COLOR_RESET)"
	@echo ""
	@echo "$(COLOR_SUCCESS)Available targets:$(COLOR_RESET)"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  $(COLOR_INFO)%-15s$(COLOR_RESET) %s\n", $$1, $$2}'
	@echo ""

# ==============================================================================
# Build Targets
# ==============================================================================

build: ## Build Docker images
	@echo "$(COLOR_INFO)Building Docker images...$(COLOR_RESET)"
	$(DOCKER_COMPOSE) build
	@echo "$(COLOR_SUCCESS)Build complete!$(COLOR_RESET)"

build-no-cache: ## Build Docker images without cache
	@echo "$(COLOR_INFO)Building Docker images (no cache)...$(COLOR_RESET)"
	$(DOCKER_COMPOSE) build --no-cache
	@echo "$(COLOR_SUCCESS)Build complete!$(COLOR_RESET)"

build-backend: ## Build backend image only
	@echo "$(COLOR_INFO)Building backend image...$(COLOR_RESET)"
	$(DOCKER_COMPOSE) build backend
	@echo "$(COLOR_SUCCESS)Backend build complete!$(COLOR_RESET)"

build-frontend: ## Build frontend image only
	@echo "$(COLOR_INFO)Building frontend image...$(COLOR_RESET)"
	$(DOCKER_COMPOSE) build frontend
	@echo "$(COLOR_SUCCESS)Frontend build complete!$(COLOR_RESET)"

# ==============================================================================
# Runtime Targets
# ==============================================================================

up: ## Start all services (foreground)
	@echo "$(COLOR_INFO)Starting FlashDuel services...$(COLOR_RESET)"
	@echo "$(COLOR_WARNING)This will take 2-3 minutes for initial deployment$(COLOR_RESET)"
	$(DOCKER_COMPOSE) up

up-d: ## Start all services (background)
	@echo "$(COLOR_INFO)Starting FlashDuel services in background...$(COLOR_RESET)"
	$(DOCKER_COMPOSE) up -d
	@echo "$(COLOR_SUCCESS)Services started!$(COLOR_RESET)"
	@echo ""
	@echo "$(COLOR_INFO)Access the application:$(COLOR_RESET)"
	@echo "  Frontend: http://localhost:5173"
	@echo "  Backend:  http://localhost:8080"
	@echo ""
	@echo "$(COLOR_INFO)View logs:$(COLOR_RESET)"
	@echo "  make logs"

down: ## Stop all services
	@echo "$(COLOR_INFO)Stopping FlashDuel services...$(COLOR_RESET)"
	$(DOCKER_COMPOSE) down
	@echo "$(COLOR_SUCCESS)Services stopped$(COLOR_RESET)"

restart: ## Restart all services
	@echo "$(COLOR_INFO)Restarting FlashDuel services...$(COLOR_RESET)"
	$(DOCKER_COMPOSE) restart
	@echo "$(COLOR_SUCCESS)Services restarted$(COLOR_RESET)"

restart-backend: ## Restart backend service
	@echo "$(COLOR_INFO)Restarting backend...$(COLOR_RESET)"
	$(DOCKER_COMPOSE) restart backend
	@echo "$(COLOR_SUCCESS)Backend restarted$(COLOR_RESET)"

restart-frontend: ## Restart frontend service
	@echo "$(COLOR_INFO)Restarting frontend...$(COLOR_RESET)"
	$(DOCKER_COMPOSE) restart frontend
	@echo "$(COLOR_SUCCESS)Frontend restarted$(COLOR_RESET)"

# ==============================================================================
# Logging Targets
# ==============================================================================

logs: ## Follow logs from all services
	$(DOCKER_COMPOSE) logs -f

logs-backend: ## Follow backend logs
	$(DOCKER_COMPOSE) logs -f backend

logs-frontend: ## Follow frontend logs
	$(DOCKER_COMPOSE) logs -f frontend

logs-tail: ## Show last 100 lines of logs
	$(DOCKER_COMPOSE) logs --tail=100

# ==============================================================================
# Debugging Targets
# ==============================================================================

shell-backend: ## Open shell in backend container
	@echo "$(COLOR_INFO)Opening backend shell...$(COLOR_RESET)"
	$(DOCKER_COMPOSE) exec backend bash

shell-frontend: ## Open shell in frontend container
	@echo "$(COLOR_INFO)Opening frontend shell...$(COLOR_RESET)"
	$(DOCKER_COMPOSE) exec frontend sh

ps: ## Show running containers
	$(DOCKER_COMPOSE) ps

health: ## Check service health status
	@echo "$(COLOR_INFO)Checking service health...$(COLOR_RESET)"
	@echo ""
	@echo "$(COLOR_INFO)Backend:$(COLOR_RESET)"
	@$(DOCKER_COMPOSE) exec backend /app/docker/healthcheck.sh || echo "$(COLOR_ERROR)Backend unhealthy$(COLOR_RESET)"
	@echo ""
	@echo "$(COLOR_INFO)Frontend:$(COLOR_RESET)"
	@curl -sf http://localhost:5173/ > /dev/null && echo "$(COLOR_SUCCESS)Frontend healthy$(COLOR_RESET)" || echo "$(COLOR_ERROR)Frontend unhealthy$(COLOR_RESET)"

inspect-volumes: ## Inspect Docker volumes
	@echo "$(COLOR_INFO)Docker volumes:$(COLOR_RESET)"
	@docker volume ls | grep flashduel

inspect-network: ## Inspect Docker network
	@echo "$(COLOR_INFO)Docker network:$(COLOR_RESET)"
	@docker network inspect flashduel_flashduel_network

# ==============================================================================
# Cleanup Targets
# ==============================================================================

clean: ## Stop services and remove containers
	@echo "$(COLOR_WARNING)Stopping and removing containers...$(COLOR_RESET)"
	$(DOCKER_COMPOSE) down
	@echo "$(COLOR_SUCCESS)Cleanup complete$(COLOR_RESET)"

clean-volumes: ## Remove all volumes (CAUTION: destroys data)
	@echo "$(COLOR_ERROR)WARNING: This will delete all persistent data!$(COLOR_RESET)"
	@read -p "Are you sure? [y/N] " -n 1 -r; \
	echo ""; \
	if [[ $$REPLY =~ ^[Yy]$$ ]]; then \
		$(DOCKER_COMPOSE) down -v; \
		echo "$(COLOR_SUCCESS)Volumes removed$(COLOR_RESET)"; \
	else \
		echo "$(COLOR_INFO)Cancelled$(COLOR_RESET)"; \
	fi

clean-images: ## Remove Docker images
	@echo "$(COLOR_WARNING)Removing FlashDuel images...$(COLOR_RESET)"
	docker rmi flashduel-backend flashduel-frontend || true
	@echo "$(COLOR_SUCCESS)Images removed$(COLOR_RESET)"

reset: clean-volumes build up-d ## Full reset: clean + rebuild + start

# ==============================================================================
# Testing Targets
# ==============================================================================

test-backend: ## Test backend health
	@echo "$(COLOR_INFO)Testing backend...$(COLOR_RESET)"
	@curl -f http://localhost:8080/ && echo "$(COLOR_SUCCESS)Backend OK$(COLOR_RESET)" || echo "$(COLOR_ERROR)Backend FAILED$(COLOR_RESET)"

test-frontend: ## Test frontend health
	@echo "$(COLOR_INFO)Testing frontend...$(COLOR_RESET)"
	@curl -f http://localhost:5173/ && echo "$(COLOR_SUCCESS)Frontend OK$(COLOR_RESET)" || echo "$(COLOR_ERROR)Frontend FAILED$(COLOR_RESET)"

test: test-backend test-frontend ## Test all services

# ==============================================================================
# Utility Targets
# ==============================================================================

backup: ## Backup persistent data
	@echo "$(COLOR_INFO)Backing up persistent data...$(COLOR_RESET)"
	@mkdir -p backups
	@docker run --rm \
		-v flashduel_linera_data:/data \
		-v $$(pwd)/backups:/backup \
		alpine tar czf /backup/flashduel-backup-$$(date +%Y%m%d-%H%M%S).tar.gz /data
	@echo "$(COLOR_SUCCESS)Backup complete: backups/$(COLOR_RESET)"

restore: ## Restore persistent data from backup (set BACKUP_FILE=path/to/backup.tar.gz)
	@if [ -z "$(BACKUP_FILE)" ]; then \
		echo "$(COLOR_ERROR)Error: BACKUP_FILE not specified$(COLOR_RESET)"; \
		echo "Usage: make restore BACKUP_FILE=backups/flashduel-backup-YYYYMMDD-HHMMSS.tar.gz"; \
		exit 1; \
	fi
	@echo "$(COLOR_INFO)Restoring from $(BACKUP_FILE)...$(COLOR_RESET)"
	@$(DOCKER_COMPOSE) down
	@docker run --rm \
		-v flashduel_linera_data:/data \
		-v $$(pwd)/$(BACKUP_FILE):/backup.tar.gz \
		alpine sh -c "rm -rf /data/* && tar xzf /backup.tar.gz -C /"
	@echo "$(COLOR_SUCCESS)Restore complete$(COLOR_RESET)"

stats: ## Show resource usage statistics
	@docker stats --no-stream flashduel-backend flashduel-frontend

# ==============================================================================
# Development Targets
# ==============================================================================

dev: build up-d logs ## Build, start in background, and follow logs

watch: ## Watch logs and auto-reload on changes
	@echo "$(COLOR_INFO)Watching logs (Ctrl+C to stop)...$(COLOR_RESET)"
	@$(DOCKER_COMPOSE) logs -f --tail=50
