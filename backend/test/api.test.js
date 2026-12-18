// Usa um banco em memória: os testes nunca mexem no banco.sqlite de verdade
process.env.BANCO = ':memory:';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/server');
const db = require('../src/db');
const { gerarHash } = require('../src/seguranca');

let servidor;
let endereco;

before(() => {
  const inserir = db.prepare('INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES (?, ?, ?, ?)');
  inserir.run('Admin Teste', 'admin@teste.com', gerarHash('senha-admin'), 'admin');
  inserir.run('Operador Teste', 'operador@teste.com', gerarHash('senha-operador'), 'operador');

  servidor = app.listen(0);
  endereco = `http://localhost:${servidor.address().port}`;
});

after(() => {
  servidor.close();
});

// Faz uma requisição e devolve { status, corpo }
async function pedir(metodo, caminho, { token, corpo } = {}) {
  const resposta = await fetch(endereco + caminho, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const texto = await resposta.text();
  return { status: resposta.status, corpo: texto ? JSON.parse(texto) : null };
}

async function login(email, senha) {
  const { corpo } = await pedir('POST', '/api/login', { corpo: { email, senha } });
  return corpo.token;
}

test('rota de saúde responde sem login', async () => {
  const { status, corpo } = await pedir('GET', '/api/saude');
  assert.equal(status, 200);
  assert.equal(corpo.ok, true);
});

test('rotas protegidas recusam pedido sem token', async () => {
  const { status } = await pedir('GET', '/api/clientes');
  assert.equal(status, 401);
});

test('login com senha errada é recusado', async () => {
  const { status, corpo } = await pedir('POST', '/api/login', {
    corpo: { email: 'admin@teste.com', senha: 'errada' },
  });
  assert.equal(status, 401);
  assert.equal(corpo.erro, 'E-mail ou senha inválidos.');
});

test('login certo devolve token e não devolve o hash da senha', async () => {
  const { status, corpo } = await pedir('POST', '/api/login', {
    corpo: { email: 'admin@teste.com', senha: 'senha-admin' },
  });
  assert.equal(status, 200);
  assert.ok(corpo.token);
  assert.equal(corpo.usuario.perfil, 'admin');
  assert.equal(corpo.usuario.senha_hash, undefined);
});

test('cadastro de cliente: inválido, válido e repetido', async () => {
  const token = await login('admin@teste.com', 'senha-admin');
  const cliente = {
    nome: 'Cliente Teste',
    documento: '529.982.247-25',
    email: 'cliente@teste.com',
    telefone: '(11) 90000-0000',
  };

  const invalido = await pedir('POST', '/api/clientes', { token, corpo: { ...cliente, documento: '123.456.789-00' } });
  assert.equal(invalido.status, 400);
  assert.equal(invalido.corpo.erro, 'CPF ou CNPJ inválido.');

  const valido = await pedir('POST', '/api/clientes', { token, corpo: cliente });
  assert.equal(valido.status, 201);
  assert.equal(valido.corpo.documento, '52998224725');

  const repetido = await pedir('POST', '/api/clientes', { token, corpo: cliente });
  assert.equal(repetido.status, 409);
});

test('operador não pode excluir cliente', async () => {
  const token = await login('operador@teste.com', 'senha-operador');
  const { status } = await pedir('DELETE', '/api/clientes/1', { token });
  assert.equal(status, 403);
});