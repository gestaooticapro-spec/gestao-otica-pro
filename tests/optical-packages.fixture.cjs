const { hash } = require('../src/lib/optical-knowledge/contract.ts')
const { expanded } = require('../src/lib/optical-knowledge/editions.ts')
const { pilot } = require('../src/lib/optical-knowledge/pilot.ts')

exports.published = async (ids,reader,known) => ids.map(edition => {
  const data = (reader === 2 ? expanded : pilot).find(p => p.edition === edition)
  const sha256 = data ? hash(data) : null
  return { edition, sha256, data: data && !known.includes(sha256) ? data : null }
})
