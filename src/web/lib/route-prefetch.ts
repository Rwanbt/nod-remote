const loaders: Array<[RegExp, () => Promise<unknown>]> = [
  [/^\/artifacts(?:\/|$)/, () => import('../pages/artifacts')],
  [/^\/apps(?:\/|$)/, () => import('../pages/apps')],
  [/^\/channels(?:\/|$)/, () => import('../pages/channels')],
  [/^\/tasks(?:\/|$)/, () => import('../pages/tasks')],
  [/^\/usage(?:\/|$)/, () => import('../pages/usage')],
  [/^\/vault(?:\/|$)/, () => import('../pages/vault')],
  [/^\/settings(?:\/|$)/, () => import('../components/account-settings')],
];

const started = new Set<string>();

export function prefetchRoute(path: string) {
  const match = loaders.find(([pattern]) => pattern.test(path));
  if (!match || started.has(path)) return;
  started.add(path);
  void match[1]().catch(() => started.delete(path));
}

export function prefetchRoutes(paths: readonly string[]) {
  for (const path of paths) prefetchRoute(path);
}

export const primaryRoutes = ['/artifacts', '/apps', '/channels', '/tasks', '/settings'] as const;
