/**
 * Type declarations for src/batch/agent-session-lane-context.mjs (SP-1020).
 * Consumed by extensions/spine/worker-tools.ts under tsconfig.json (strict).
 */

export interface LaneContext {
	taskFolder?: string;
	worktreePath?: string;
	taskId?: string;
	laneNumber?: number;
	laneId?: string;
	laneCorrelationId?: string;
	projectRoot?: string;
	batchId?: string;
}

export declare function createLaneContext(params?: Partial<LaneContext>): LaneContext;

export declare function runWithLaneContext<T>(context: LaneContext, fn: () => T): T;

export declare function getLaneContext(): LaneContext | undefined;

export declare function laneContextValue(
	envName: string,
): string | number | undefined;
