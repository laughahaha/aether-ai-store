import { getDb } from '../src/db.js';
import { getCurrentShanghaiSlot, syncXihuInventory } from '../src/xihu-sync.js';

const db = await getDb();
try {
  const { slotKey } = getCurrentShanghaiSlot();
  const summary = await syncXihuInventory(db, { slot: slotKey });
  console.log('[XIHU CLI Sync Result]', JSON.stringify(summary, null, 2));
} finally {
  db.close();
}
