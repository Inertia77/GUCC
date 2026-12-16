// Localized presentation only; never mutate catalog IDs or API values.
import { dbGameLabel } from './api.js?v=sa1';
export function gameFilterLabel(game) {
  const code = String(game.game_code || '');
  const full = String(game.game_code_full || '');
  const prefix = [code, full].some(v => v.toUpperCase() === 'AZUR_PROMILIA') ? '蓝'
    : [code, full].some(v => v.toUpperCase() === 'SILVER_PALACE') ? '白' : code;
  return prefix ? prefix + ' · ' + dbGameLabel(game) : dbGameLabel(game);
}
