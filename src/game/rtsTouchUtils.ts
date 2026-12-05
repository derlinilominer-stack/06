import type { ActiveCursorMode, RtsTouchMode } from './types';

export type TouchTapResolution =
  | 'DEPLOY'
  | 'CURSOR_ORDER'
  | 'SELECT_UNIT'
  | 'ATTACK_UNIT'
  | 'MOVE_ORDER'
  | 'ATTACK_MOVE_ORDER'
  | 'CLEAR_SELECTION';

export function cycleRtsTouchMode(current: RtsTouchMode): RtsTouchMode {
  if (current === 'select') return 'pan';
  if (current === 'pan') return 'order';
  if (current === 'order') return 'attack_move';
  return 'select';
}

export function resolveSingleTouchTapAction(params: {
  touchMode: RtsTouchMode;
  cursorMode: ActiveCursorMode;
  hasDeploySpec: boolean;
  hasSelectedUnits: boolean;
  hitFriendlyUnit: boolean;
  hitEnemyUnit: boolean;
}): TouchTapResolution {
  if (params.cursorMode === 'DEPLOY' && params.hasDeploySpec) {
    return 'DEPLOY';
  }
  if (params.cursorMode !== 'DEFAULT') {
    return 'CURSOR_ORDER';
  }

  if (params.touchMode === 'attack_move') {
    if (params.hitEnemyUnit && params.hasSelectedUnits) return 'ATTACK_UNIT';
    if (params.hasSelectedUnits) return 'ATTACK_MOVE_ORDER';
    if (params.hitFriendlyUnit) return 'SELECT_UNIT';
    return 'CLEAR_SELECTION';
  }

  if (params.touchMode === 'order') {
    if (params.hitEnemyUnit && params.hasSelectedUnits) return 'ATTACK_UNIT';
    if (params.hasSelectedUnits) return 'MOVE_ORDER';
    if (params.hitFriendlyUnit) return 'SELECT_UNIT';
    return 'CLEAR_SELECTION';
  }

  // 'select' or 'pan'
  if (params.hitFriendlyUnit) {
    return 'SELECT_UNIT';
  }
  return 'CLEAR_SELECTION';
}
