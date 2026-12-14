const crypto = require('node:crypto');

function gerarHash(senha) {
  const sal = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(senha, sal, 64).toString('hex');
  return `${sal}:${hash}`;
}

function conferirSenha(senha, guardado) {
  const [sal, hash] = guardado.split(':');
  const tentativa = crypto.scryptSync(senha, sal, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(tentativa, 'hex'));
}

module.exports = { gerarHash, conferirSenha };