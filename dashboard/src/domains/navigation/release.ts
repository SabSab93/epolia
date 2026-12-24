export function releaseLabel(version: string, target = 'local', tag = '', commit = '') {
  if (tag) {
    const valid =
      target === 'dev'
        ? /^dev-v(\d+\.\d+\.\d+)-rc(?:0|[1-9]\d*)$/
        : target === 'prod'
          ? /^v(\d+\.\d+\.\d+)$/
          : undefined
    if (valid?.exec(tag)?.[1] !== version) throw new Error('Unexpected Admin tag or environment')
    return target.toUpperCase() + ' · ' + tag
  }
  const short = /^[a-f0-9]{40}$/.test(commit) ? ' · ' + commit.slice(0, 7) : ''
  const environment = target === 'dev' || target === 'prod' ? target.toUpperCase() : 'Local'
  return environment + ' · ' + version + short
}
