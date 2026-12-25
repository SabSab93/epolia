export function releaseLabel(version: string, target = 'local', tag = '') {
  if (tag) {
    const valid =
      target === 'dev'
        ? /^dev-v(\d+\.\d+\.\d+)-rc(?:0|[1-9]\d*)$/
        : target === 'prod'
          ? /^v(\d+\.\d+\.\d+)$/
          : undefined
    if (valid?.exec(tag)?.[1] !== version) throw new Error('Unexpected Admin tag or environment')
  }
  return 'v' + version
}
