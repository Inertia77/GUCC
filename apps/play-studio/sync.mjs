// Only session facts and personal preferences cross this boundary.
export const snapshot = ({active,policies,history}) => ({active,policies,history});
const canonical = value => JSON.stringify(value,(_,v)=>
  v && typeof v==='object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v);
export const equal = (a,b) => canonical(a)===canonical(b);

export function reconcile(local, remote, prefer) {
  const mine=snapshot(local);
  if(!remote) {
    if(local.cloudVersion) throw Error('云端记录缺失，已保留本机数据');
    return mine;
  }
  const cloud=remote.payload;
  if(!Array.isArray(cloud?.history)||!Array.isArray(cloud.policies)||!('active' in cloud))
    throw Error('云端格式异常');
  if(!local.dirty && local.cloudVersion) return cloud;
  if(local.cloudVersion===remote.version) return mine;
  const add=(a,b,key)=>[...new Map([...a,...b].map(x=>[x[key],x])).values()];
  const history=add(mine.history,cloud.history,'id').sort((a,b)=>b.started-a.started);
  const conflict=mine.policies.some(a=>cloud.policies.some(b=>b.key===a.key&&!equal(a,b)))
    || (!equal(mine.active,cloud.active) && (local.cloudVersion || (mine.active&&cloud.active)));
  if(conflict&&!prefer)return null;
  const [other,chosen]=prefer==='local'?[cloud,mine]:[mine,cloud];
  let active=conflict ? chosen.active : mine.active||cloud.active;
  if(active&&history.some(s=>s.id===active.id))active=null;
  return {history,active,policies:add(other.policies,chosen.policies,'key')};
}

export async function exchange(local,request,prefer,expected) {
  const read=async()=>{
    const rows=await request('GET','');
    if(!Array.isArray(rows)||rows.length>1||rows.some(x=>!x.version))throw Error('云端响应异常');
    return rows[0];
  };
  const remote=await read();
  if(prefer&&remote?.version!==expected)throw Error('云端再次变化，请重新核对');
  const payload=reconcile(local,remote,prefer);
  if(!payload)return {conflict:remote};
  if(remote&&equal(payload,remote.payload))return remote;
  const version=crypto.randomUUID();
  const rows=await request(remote?'PATCH':'POST',remote?'&version=eq.'+encodeURIComponent(remote.version):'',{payload,version});
  if(rows?.length!==1||rows[0].version!==version)throw Error('版本已变化，请重试');
  const verified=await read();
  if(verified?.version!==version||!equal(verified.payload,payload))throw Error('回读不一致，请重试');
  return verified;
}
