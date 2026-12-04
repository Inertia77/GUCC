"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const ROOT = path.resolve(__dirname, "..");
const read = (relativePath) => fs.readFileSync(path.join(ROOT, relativePath), "utf8");

(async () => {
  const guardsPath = path.join(ROOT, "apps/command-center/src/record-guards.mjs");
  const {
    findDuplicateCharacter,
    assertNewCharacterUnique,
    findDuplicateVersion,
    assertNewVersionUnique
  } = await import(pathToFileURL(guardsPath).href);

  const characters = [
    { id: "c1", game_code: "绝", character_name: "叶瞬光" },
    { id: "c2", game_code: "鸣", character_name: "守岸人" }
  ];
  assert.equal(findDuplicateCharacter(characters, { game_code: "绝", name: " 叶瞬光 " })?.id, "c1");
  assert.equal(findDuplicateCharacter(characters, { game_code: "鸣", name: "叶瞬光" }), null);
  assert.equal(findDuplicateCharacter(characters, { id: "c1", game_code: "绝", name: "叶瞬光" }), null);
  assert.throws(
    () => assertNewCharacterUnique(characters, { game_code: "绝", name: "叶瞬光" }),
    /已经存在.*详情\/编辑/
  );

  const versions = [
    { id: "v1", game_code: "绝", version_no: "3.2" },
    { id: "v2", game_code: "鸣", version_no: "3.6" }
  ];
  assert.equal(findDuplicateVersion(versions, { game_code: "绝", version_no: " 3.2 " })?.id, "v1");
  assert.equal(findDuplicateVersion(versions, { game_code: "鸣", version_no: "3.2" }), null);
  assert.equal(findDuplicateVersion(versions, { id: "v1", game_code: "绝", version_no: "3.2" }), null);
  assert.throws(
    () => assertNewVersionUnique(versions, { game_code: "绝", version_no: "3.2" }),
    /已经存在.*编辑已有版本/
  );

  const characterSource = read("apps/command-center/src/features/characters.js");
  assert.match(characterSource, /assertNewCharacterUnique/);
  assert.match(characterSource, /if \(!payload\.id\)/);
  assert.match(characterSource, /API\.searchCharacters/);
  assert.match(characterSource, /function renderCharacterTitle\(row\)/);
  assert.match(characterSource, /character-title-localized/);
  assert.match(characterSource, /label: 'EN'[\s\S]*label: 'JP'[\s\S]*label: 'KR'/);

  const contentStyles = read("apps/command-center/styles/content.css");
  assert.match(contentStyles, /\.character-title-localized/);
  assert.match(contentStyles, /@media \(max-width: 640px\)[\s\S]*\.character-title-localized[\s\S]*flex-basis: 100%/);

  const localizedNamesMigration = read("supabase/migrations/20260826_character_card_localized_names.sql");
  assert.match(localizedNamesMigration, /jsonb_object_agg\(cn\.lang, cn\.name/);
  assert.match(localizedNamesMigration, /cn\.lang in \('en', 'jp', 'kr'\)/);
  assert.match(localizedNamesMigration, /cn_search\.name ilike/);

  const versionSource = read("apps/command-center/src/features/versions.js");
  assert.match(versionSource, /assertNewVersionUnique/);
  assert.match(versionSource, /if \(!payload\.id\)/);
  assert.match(versionSource, /API\.searchVersions/);

  const indexSource = read("apps/command-center/index.html");
  assert.match(indexSource, /src="src\/main\.js(?:\?v=\d+)?"/);
  assert.doesNotMatch(indexSource, /main-v\d/i);
  assert.doesNotMatch(indexSource, /styles\/[^"']+-v\d/i);

  const mainSource = read("apps/command-center/src/main.js");
  // Reject versioned *legacy module imports*; GUCC chroma-v1.css is a valid versioned stylesheet.
  assert.doesNotMatch(mainSource, /^import\s+[^\n]+['"][^'"]+-v\d/mi);
  assert.match(mainSource, /initMechanisms, searchMechanisms/);
  assert.match(mainSource, /mechanisms: searchMechanisms/);
  assert(mainSource.indexOf("initMechanisms();") < mainSource.indexOf("initTabs();"), "Mechanism tab shell must exist before tab initialization");

  const apiSource = read("apps/command-center/src/api.js");
  for (const method of ["searchMechanisms", "getMechanismDetail", "saveMechanism", "deleteMechanism"]) {
    assert.match(apiSource, new RegExp(`${method}:`), `Missing API method: ${method}`);
  }

  const mechanismSource = read("apps/command-center/src/features/mechanisms.js");
  assert.match(mechanismSource, /data-tab="mechanisms"/);
  assert.match(mechanismSource, /API\.searchMechanisms/);
  assert.match(mechanismSource, /API\.getMechanismDetail/);
  assert.match(mechanismSource, /API\.saveMechanism/);
  assert.match(mechanismSource, /API\.deleteMechanism/);
  assert.match(mechanismSource, /bindCollapsibleCards/);
  assert.match(mechanismSource, /bindCollapseAllControls/);
  assert.match(mechanismSource, /renderProgressiveList/);
  assert.match(mechanismSource, /renderStructuredResourceEditor/);
  assert.match(mechanismSource, /collectStructuredResourceLinks/);
  assert.match(mechanismSource, /mechanism_type/);
  assert.match(mechanismSource, /research_status/);
  assert.doesNotMatch(mechanismSource, /mechanismSourceKind|name="source_kind"/);
  assert.doesNotMatch(read("apps/command-center/src/features/parties.js"), /partyHoldStatus|name="hold_status"/);
  assert.match(read("apps/command-center/src/fixed-field-options.js"), /mechanismResearchStatus/);
  assert.doesNotMatch(read("apps/command-center/index.html"), /partyHoldStatus/);
  const partySource = read("apps/command-center/src/features/parties.js");
  const fixedOptions = read("apps/command-center/src/fixed-field-options.js");
  const triStateMigration = read("supabase/migrations/20261106033947_gucc_party_mechanism_research_tristate.sql");
  assert.match(fixedOptions, /partyStatus: Object\.freeze\(\['◯', '△', '✕'\]\)/);
  assert.match(fixedOptions, /mechanismResearchStatus: Object\.freeze\(\['◯', '△', '✕'\]\)/);
  assert.doesNotMatch(fixedOptions, /partyHoldStatus:/);
  assert.match(partySource, /研究.*displayCharacterStatus\(row\.status\)/);
  assert.match(mechanismSource, /mechanismTypeLabel\(row\.mechanism_type\)/);
  assert.match(triStateMigration, /alter table public\.parties alter column hold_status drop not null/);
  // The previous migration introduced an unintended party-member exclusion;
  // the follow-up migration must override both RPCs without that predicate.
  const visibilityFix = read("supabase/migrations/20261106035528_restore_all_party_visibility_no_member_exclusion.sql");
  assert.match(triStateMigration, /cp\.research_status = '対象外'/);
  assert.match(visibilityFix, /CREATE OR REPLACE FUNCTION public\.app_search_parties/);
  assert.match(visibilityFix, /CREATE OR REPLACE FUNCTION public\.app_save_party/);
  assert.doesNotMatch(visibilityFix, /character_progress|阵容包含対象外角色/);
  assert.match(visibilityFix, /p\.status/);
  assert.match(visibilityFix, /p_payload->>'status'/);
  assert.match(triStateMigration, /source_kind set default 'unspecified'/);
  assert.match(triStateMigration, /m\.research_status/);
  assert.match(mechanismSource, /verified_at/);
  assert.match(mechanismSource, /window\.confirm/);

  const structuredLinksSource = read("apps/command-center/src/structured-links.js");
  for (const relationType of ["official_reference", "guide", "research", "demo", "reference"]) {
    assert.match(structuredLinksSource, new RegExp(relationType));
  }
  assert.match(structuredLinksSource, /safeExternalUrl/);
  assert.match(structuredLinksSource, /renderLinks/);
  assert.match(structuredLinksSource, /data-resource-link-field="title"/);
  assert.match(structuredLinksSource, /data-resource-link-field="url"/);
  assert.match(structuredLinksSource, /data-resource-link-field="relation_type"/);
  assert.match(structuredLinksSource, /data-resource-link-field="source"/);
  assert.match(structuredLinksSource, /data-resource-link-field="note"/);

  const mechanismStyles = read("apps/command-center/styles/mechanisms.css");
  assert.match(mechanismStyles, /data-resource-relation="official_reference"/);
  assert.match(mechanismStyles, /data-resource-relation="guide"/);
  assert.match(mechanismStyles, /data-resource-relation="research"/);
  assert.match(mechanismStyles, /data-resource-relation="demo"/);
  assert.match(mechanismStyles, /overflow-wrap: anywhere/);
  assert.match(mechanismStyles, /@media \(max-width: 760px\)/);
  assert.match(mechanismStyles, /min-height: 44px/);

  const mechanismMigration = read("supabase/migrations/20260827072049_gucc_mechanism_core_entity.sql");
  assert.match(mechanismMigration, /drop constraint if exists mechanisms_type_chk/);
  assert.match(mechanismMigration, /drop constraint if exists mechanisms_source_kind_chk/);
  assert.match(mechanismMigration, /idx_mechanisms_type_source/);
  assert.match(mechanismMigration, /entity_type, entity_id, relation_type/);
  assert.match(mechanismMigration, /'mechanism'/);
  for (const fn of ["app_search_mechanisms", "app_get_mechanism_detail", "app_save_mechanism", "app_delete_mechanism"]) {
    assert.match(mechanismMigration, new RegExp(`create or replace function public\\.${fn}`));
    assert.match(mechanismMigration, new RegExp(`grant execute on function public\\.${fn}\\(jsonb\\) to service_role`));
  }
  assert.match(mechanismMigration, /UNIQUE|already exists|Mechanism already exists/i);
  assert.match(mechanismMigration, /p_payload \? 'description'/);
  assert.match(mechanismMigration, /p_payload \? 'links'/);

  const edgeSource = read("supabase/functions/gameup-api/index.ts");
  assert.match(edgeSource, /searchMechanisms: 'app_search_mechanisms'/);
  assert.match(edgeSource, /getMechanismDetail: 'app_get_mechanism_detail'/);
  assert.match(edgeSource, /saveMechanism: 'app_save_mechanism'/);
  assert.match(edgeSource, /deleteMechanism: 'app_delete_mechanism'/);
  assert.match(edgeSource, /getUserFromToken/);
  assert.match(edgeSource, /assertAllowedUser/);

  const styleDir = path.join(ROOT, "apps/command-center/styles");
  const versionedStyles = fs.readdirSync(styleDir).filter((name) => /-v\d+(?:[._-]|$)/i.test(name));
  assert.deepEqual(versionedStyles, [], `Command Center 不应保留手工版本 CSS：${versionedStyles.join(", ")}`);

  const serviceWorker = read("sw.js");
  assert.doesNotMatch(serviceWorker, /ignoreSearch\s*:\s*true/);
  assert.doesNotMatch(serviceWorker, /CACHE_VERSION/);
  assert.match(serviceWorker, /apps\/command-center\/src\/main\.js/);
  assert.match(serviceWorker, /apps\/command-center\/src\/structured-links\.js/);
  assert.match(serviceWorker, /apps\/command-center\/src\/features\/mechanisms\.js/);
  assert.match(serviceWorker, /apps\/command-center\/styles\/mechanisms\.css/);
  assert.doesNotMatch(serviceWorker, /apps\/command-center\/styles\/[^"']+-v\d/i);

  const publisherServer = read("scripts/publisher-assistant/server.cjs");
  assert.doesNotMatch(publisherServer, /https:\/\/inertia77\.github\.io/);
  assert.match(publisherServer, /http:\/\/localhost:8000/);
  assert.match(publisherServer, /request\.method === "GET" && pathname === "\/api\/health"/);

  const snapshots = await import(pathToFileURL(path.join(ROOT, "apps/command-center/src/character-snapshot.mjs")).href);
  const map = new Map();
  const storage = { getItem: k => map.get(k), setItem: (k,v) => map.set(k,v), removeItem: k => map.delete(k) };
  const now = 1000000, query = { keyword: "", game_code: "", limit: 1000 };
  const owner = snapshots.snapshotIdentity({user:{id:"owner-a"},access_token:"test",expires_at:(now+120000)/1000},now);
  assert.equal(owner,"owner-a");
  assert.equal(snapshots.snapshotIdentity({user:{id:"owner-a"},access_token:"test",expires_at:now/1000},now),"");
  snapshots.writeCharacterSnapshot(storage,owner,query,characters,[],now);
  assert.deepEqual(snapshots.readCharacterSnapshot(storage,owner,query,now+1000).rows,characters);
  assert.equal(snapshots.readCharacterSnapshot(storage,"owner-b",query,now+1000),null);
  assert.equal(snapshots.readCharacterSnapshot(storage,owner,{...query,game_code:"绝"},now+1000),null);
  assert.equal(snapshots.readCharacterSnapshot(storage,owner,query,now+300001),null);
  snapshots.clearCharacterSnapshot(storage);
  assert.equal(snapshots.readCharacterSnapshot(storage,owner,query,now),null);
  assert.match(mainSource,/load\(\{ scopeReady: refreshDbScope\(\) \}\)/);
  assert.match(characterSource,/Promise\.all\(\[API\.searchCharacters\(query\), scope/);
  assert.match(characterSource,/request === characterSearchSequence/);
  assert.match(mainSource,/resetCharacterSearch\(\);\s*await signOut\(\)/);
  assert.match(characterSource,/page_mode: true/);
  assert.match(characterSource,/API\.searchCharacters\(\{ \.\.\.query, offset \}\)/);
  assert.match(characterSource,/const paged = !visibleCount && !revealId/);
  assert.match(read("apps/command-center/src/ui.js"),/await loadPage\(rows\.length\)/);
  snapshots.writeCharacterSnapshot(storage,owner,query,characters,[],now,588);
  assert.equal(snapshots.readCharacterSnapshot(storage,owner,query,now).total,588);
  console.log("Command Center regression tests passed.");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
