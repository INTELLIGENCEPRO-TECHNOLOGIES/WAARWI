export function isRpcConflict(error?: { code?: string } | null): boolean {
  // Accept both generations of the API while an existing client or server is updating.
  return error?.code === 'PT409' || error?.code === '40001';
}
