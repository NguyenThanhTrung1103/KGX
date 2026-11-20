// Readability only: never evidence of enabled enforcement or closed bypasses.
export function inventoryState(receipt, target = 'khonggianxanh79.io.vn') {
  return receipt.zoneList?.complete === true &&
    receipt.zones?.some(z => z.domain === target) &&
    receipt.zones.every(z => z.rateLimit?.state === 'READABLE' && z.workerRoutes?.http === 200) &&
    receipt.customDomains?.http === 200 ? 'READABLE' : 'BLOCKED_PARTIAL';
}
