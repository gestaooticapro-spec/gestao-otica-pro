function validEditorial(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      Object.keys(data).length !== 2 || !Object.hasOwn(data,'designs') || !Object.hasOwn(data,'treatments')) return false
  for (const name of ['designs','treatments']) {
    const group = data[name]
    if (!group || typeof group !== 'object' || Array.isArray(group)) return false
    const keys = Object.keys(group)
    if (!keys.length || keys.length > 512) return false
    for (const key of keys) {
      const text = group[key]
      if (!/^[a-z0-9][a-z0-9. -]{0,95}$/.test(key) || Object.hasOwn(Object.prototype,key) ||
          typeof text !== 'string' || !text.trim() || text.length > 240 ||
          /[<>\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(text)) return false
    }
  }
  return Buffer.byteLength(JSON.stringify(data)) <= 65536
}

module.exports = { validEditorial }
