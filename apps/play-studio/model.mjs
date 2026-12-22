export function elapsed(s, now) {
  return s.ms + (s.state === 'active' ? Math.max(0, now - s.since) : 0);
}

export function advice(s, now) {
  const used = elapsed(s, now);
  if (s.state === 'ended') return '';
  if (s.budget && used >= s.budget * 60000) return '已到预算，可以结束本次游玩。';
  if (!s.challenge) return '';
  if (s.misses >= 3) return '连续三次未达标，建议暂停换个思路。';
  if (used - s.lastIdea >= 900000) return '已有 15 分钟没有新思路，可以先休息。';
  return '';
}

export function start(game, plan, now, id) {
  const budget = Number(plan.budget || 0);
  if (!Number.isInteger(budget) || budget < 0 || budget > 1440) throw Error('请检查时间预算');
  const challenge = plan.mode === '高难挑战';
  if (challenge && !plan.boss.trim()) throw Error('请填写挑战对象');
  if (challenge && game.game_kind === 'live_service' && !['CN','GLOBAL'].includes(game.server_scope))
    throw Error('请先在游戏档案确认区服');
  return {
    id, game:game.game_key, name:game.game_name, mode:plan.mode, budget, challenge,
    ...(challenge ? {region:game.server_scope, boss:plan.boss, cycle:plan.cycle,
      ideal:plan.ideal, acceptable:plan.acceptable} : {}),
    state:'active', started:now, since:now, ms:0, lastIdea:0, misses:0, attempts:[]
  };
}

export function change(s, op, data, now) {
  if (!s || s.state === 'ended') throw Error('会话已结束');
  const ms = elapsed(s, now);
  if (op === 'pause' && s.state === 'active') return {...s, ms, state:'paused'};
  if (op === 'resume' && s.state === 'paused') return {...s, since:now, state:'active'};
  if (op === 'attempt' && s.challenge && s.state === 'active') {
    return {...s, misses:data.result === '未达标' ? s.misses+1 : 0,
      lastIdea:data.idea?.trim() ? ms : s.lastIdea,
      attempts:[...s.attempts, {...data, at:now}]};
  }
  if (op === 'end') return {...s, ms, state:'ended', ended:now,
    note:data.note, reason:data.reason, outcome:s.challenge ? data.outcome : null,
    reward:s.challenge ? data.reward : null};
  throw Error('当前状态无法执行该操作');
}
