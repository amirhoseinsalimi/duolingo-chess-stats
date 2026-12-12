// Restrict the entire authority and reject credentials, ports, fragments and query data.
export function isAvatar(value: string) {
  return /^https:\/\/(d35aaqx5ub95lt|d3gq3s1iyyx31w)\.cloudfront\.net\/[\w./%-]+$/.test(value);
}
export function isMatchLink(value: string) {
  return /^https:\/\/www\.duolingo\.com\/chess-matches\/[\w/-]+$/.test(value);
}
