import { BattleStatus } from '../lib/graphql';
import { ArrowRight, CheckCircle, Clock, Loader2 } from 'lucide-react';

interface MessageFlowDiagramProps {
  status: BattleStatus | string;
  compact?: boolean;
}

// Define the 8-message flow steps
const MESSAGE_FLOW = [
  { id: 1, from: 'Battle', to: 'Bot', message: 'ChallengeRequest', status: 'Pending' },
  { id: 2, from: 'Bot', to: 'Battle', message: 'ChallengeAccepted', status: 'Pending' },
  { id: 3, from: 'Battle', to: 'Oracle', message: 'PriceRequest (Start)', status: 'WaitingForStartPrice' },
  { id: 4, from: 'Oracle', to: 'Battle', message: 'PriceResponse (Start)', status: 'WaitingForStartPrice' },
  { id: 5, from: 'Battle', to: 'Oracle', message: 'PriceRequest (Final)', status: 'WaitingForFinalPrice' },
  { id: 6, from: 'Oracle', to: 'Battle', message: 'PriceResponse (Final)', status: 'WaitingForFinalPrice' },
  { id: 7, from: 'Battle', to: 'Players', message: 'BattleResultNotification', status: 'WaitingForStatsAck' },
  { id: 8, from: 'Players', to: 'Battle', message: 'StatsAcknowledged', status: 'WaitingForStatsAck' },
];

// Map status to completed step count
function getCompletedSteps(status: BattleStatus | string): number {
  const statusStr = typeof status === 'string' ? status.toUpperCase().replace(/_/g, '') : status;

  switch (statusStr) {
    case 'PENDING':
    case BattleStatus.Pending:
      return 0; // Waiting for step 1-2
    case 'WAITINGFORSTARTPRICE':
    case BattleStatus.WaitingForStartPrice:
      return 2; // Steps 1-2 done, waiting for 3-4
    case 'ACTIVE':
    case BattleStatus.Active:
      return 4; // Steps 1-4 done, countdown running
    case 'WAITINGFORFINALPRICE':
    case BattleStatus.WaitingForFinalPrice:
      return 4; // Steps 1-4 done, waiting for 5-6
    case 'WAITINGFORSTATSACK':
    case BattleStatus.WaitingForStatsAck:
      return 6; // Steps 1-6 done, waiting for 7-8
    case 'FULLYSETTLED':
    case BattleStatus.FullySettled:
      return 8; // All done!
    default:
      return 0;
  }
}

function getChainColor(chain: string): string {
  switch (chain.toLowerCase()) {
    case 'battle':
      return 'bg-cyan-500';
    case 'oracle':
      return 'bg-purple-500';
    case 'player':
    case 'players':
      return 'bg-green-500';
    case 'bot':
      return 'bg-orange-500';
    default:
      return 'bg-gray-500';
  }
}

export function MessageFlowDiagram({ status, compact = false }: MessageFlowDiagramProps) {
  const completedSteps = getCompletedSteps(status);
  const currentStep = completedSteps + 1;

  if (compact) {
    // Compact view: just show progress bar
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-gray-400">Cross-Chain Progress</span>
          <span className="text-cyan-400">{completedSteps}/8 messages</span>
        </div>
        <div className="h-2 bg-gray-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-cyan-500 via-purple-500 to-green-500 transition-all duration-500"
            style={{ width: `${(completedSteps / 8) * 100}%` }}
          />
        </div>
        <div className="flex justify-between text-[10px] text-gray-500">
          <span>Challenge</span>
          <span>Start Price</span>
          <span>Final Price</span>
          <span>Stats</span>
        </div>
      </div>
    );
  }

  // Full view: show all 8 message steps
  return (
    <div className="border border-cyan-900/30 rounded-lg bg-black/40 p-4">
      <div className="text-xs font-bold text-cyan-400 uppercase tracking-wider mb-4">
        8-Message Cross-Chain Flow
      </div>

      <div className="space-y-2">
        {MESSAGE_FLOW.map((step, index) => {
          const isCompleted = index < completedSteps;
          const isCurrent = index === completedSteps;
          const isPending = index > completedSteps;

          return (
            <div
              key={step.id}
              className={`
                flex items-center gap-2 p-2 rounded-lg transition-all
                ${isCompleted ? 'bg-green-900/20 border border-green-500/30' : ''}
                ${isCurrent ? 'bg-yellow-900/20 border border-yellow-500/50 animate-pulse' : ''}
                ${isPending ? 'opacity-40' : ''}
              `}
            >
              {/* Step number */}
              <div className={`
                w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold
                ${isCompleted ? 'bg-green-500 text-black' : ''}
                ${isCurrent ? 'bg-yellow-500 text-black' : ''}
                ${isPending ? 'bg-gray-700 text-gray-400' : ''}
              `}>
                {isCompleted ? <CheckCircle className="w-3 h-3" /> : step.id}
              </div>

              {/* From chain */}
              <div className={`
                px-2 py-0.5 rounded text-[10px] font-medium
                ${getChainColor(step.from)} text-black
              `}>
                {step.from}
              </div>

              {/* Arrow */}
              <ArrowRight className={`w-3 h-3 ${isCompleted ? 'text-green-400' : isCurrent ? 'text-yellow-400' : 'text-gray-600'}`} />

              {/* To chain */}
              <div className={`
                px-2 py-0.5 rounded text-[10px] font-medium
                ${getChainColor(step.to)} text-black
              `}>
                {step.to}
              </div>

              {/* Message name */}
              <div className="flex-1 text-xs text-gray-300">
                {step.message}
              </div>

              {/* Status icon */}
              {isCompleted && <CheckCircle className="w-4 h-4 text-green-400" />}
              {isCurrent && <Loader2 className="w-4 h-4 text-yellow-400 animate-spin" />}
              {isPending && <Clock className="w-4 h-4 text-gray-600" />}
            </div>
          );
        })}
      </div>

      {/* Summary */}
      <div className="mt-4 pt-3 border-t border-gray-800 flex items-center justify-between text-xs">
        <span className="text-gray-400">
          {completedSteps === 8 ? (
            <span className="text-green-400">All cross-chain messages completed!</span>
          ) : (
            <>Waiting for message {currentStep} of 8</>
          )}
        </span>
        <span className="text-cyan-400 font-mono">
          {completedSteps}/8
        </span>
      </div>
    </div>
  );
}

// Mini version for inline display
export function MessageFlowMini({ status }: { status: BattleStatus | string }) {
  const completedSteps = getCompletedSteps(status);

  return (
    <div className="flex items-center gap-1">
      {[...Array(8)].map((_, i) => (
        <div
          key={i}
          className={`
            w-2 h-2 rounded-full transition-all
            ${i < completedSteps ? 'bg-green-500' : ''}
            ${i === completedSteps ? 'bg-yellow-500 animate-pulse' : ''}
            ${i > completedSteps ? 'bg-gray-700' : ''}
          `}
          title={MESSAGE_FLOW[i]?.message || ''}
        />
      ))}
      <span className="text-[10px] text-gray-500 ml-1">
        {completedSteps}/8
      </span>
    </div>
  );
}
