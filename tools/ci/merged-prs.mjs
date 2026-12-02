// pulls 是 GitHub「commit 關聯的 PR」API 的回應；只算已合併、而且合併進 baseRef 的 PR
export function countMergedPrs(pulls, baseRef) {
  if (!Array.isArray(pulls)) return 0;
  return pulls.filter(
    (pull) => pull != null && pull.merged_at != null && pull.base != null && pull.base.ref === baseRef,
  ).length;
}
