// Usa um banco em memória: os testes nunca mexem no banco.sqlite de verdade
process.env.BANCO = ':memory:';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/server');
const db = require('../src/db');
const { gerarHash } = require('../src/seguranca');

let servidor;
let endereco;
let tokenAdmin;
let tokenOperador;
let clienteId;

// Data no formato AAAA-MM-DD, "dias" a partir de hoje (negativo = no passado)
function diasAPartirDeHoje(dias) {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mes}-${dia}`;
}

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

// Cadastra uma nota com valores padrão; "extra" troca o que for preciso
async function criarNota(extra) {
  return pedir('POST', '/api/notas', {
    token: tokenAdmin,
    corpo: {
      cliente_id: clienteId,
      data_emissao: diasAPartirDeHoje(-30),
      data_vencimento: diasAPartirDeHoje(30),
      valor: '100,00',
      ...extra,
    },
  });
}

async function statusDa(numero) {
  const { corpo } = await pedir('GET', '/api/notas', { token: tokenAdmin });
  return corpo.find((nota) => nota.numero === numero);
}

before(async () => {
  const inserir = db.prepare('INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES (?, ?, ?, ?)');
  inserir.run('Admin Teste', 'admin@teste.com', gerarHash('senha-admin'), 'admin');
  inserir.run('Operador Teste', 'operador@teste.com', gerarHash('senha-operador'), 'operador');

  servidor = app.listen(0);
  endereco = `http://localhost:${servidor.address().port}`;

  tokenAdmin = await login('admin@teste.com', 'senha-admin');
  tokenOperador = await login('operador@teste.com', 'senha-operador');

  const { corpo } = await pedir('POST', '/api/clientes', {
    token: tokenAdmin,
    corpo: {
      nome: 'Empresa Teste Ltda',
      documento: '11.222.333/0001-81',
      email: 'empresa@teste.com',
      telefone: '(11) 3000-0000',
    },
  });
  clienteId = corpo.id;
});

after(() => {
  servidor.close();
});

test('cadastro de nota: validações e conversão do valor', async () => {
  const vencimentoAntes = await criarNota({
    numero: 'T-001',
    data_emissao: diasAPartirDeHoje(0),
    data_vencimento: diasAPartirDeHoje(-1),
  });
  assert.equal(vencimentoAntes.status, 400);
  assert.equal(vencimentoAntes.corpo.erro, 'O vencimento não pode ser antes da emissão.');

  const valorZero = await criarNota({ numero: 'T-001', valor: '0' });
  assert.equal(valorZero.status, 400);

  const certa = await criarNota({ numero: 'T-001', valor: '1.234,56' });
  assert.equal(certa.status, 201);
  assert.equal(certa.corpo.valor_centavos, 123456);

  const repetida = await criarNota({ numero: 'T-001' });
  assert.equal(repetida.status, 409);
});

test('status calculado pela data de vencimento', async () => {
  await criarNota({ numero: 'T-VENCIDA', data_vencimento: diasAPartirDeHoje(-10) });
  await criarNota({ numero: 'T-A-VENCER', data_vencimento: diasAPartirDeHoje(3) });
  await criarNota({ numero: 'T-EM-ABERTO', data_vencimento: diasAPartirDeHoje(25) });

  assert.equal((await statusDa('T-VENCIDA')).status, 'vencida');
  assert.equal((await statusDa('T-A-VENCER')).status, 'a_vencer');
  assert.equal((await statusDa('T-EM-ABERTO')).status, 'em_aberto');
});

test('pagamento parcial, controle de saldo e status paga', async () => {
  const { corpo: nota } = await criarNota({ numero: 'T-PAGAR', valor: '100,00' });
  const pagar = (valor) =>
    pedir('POST', `/api/notas/${nota.id}/pagamentos`, {
      token: tokenOperador,
      corpo: { valor, data_pagamento: diasAPartirDeHoje(0) },
    });

  assert.equal((await pagar('40,00')).status, 201);
  assert.equal((await statusDa('T-PAGAR')).saldo_centavos, 6000);

  const demais = await pagar('70,00');
  assert.equal(demais.status, 400);
  assert.equal(demais.corpo.erro, 'O valor ultrapassa o saldo da nota (R$ 60,00).');

  assert.equal((await pagar('60,00')).status, 201);
  assert.equal((await statusDa('T-PAGAR')).status, 'paga');

  const depoisDePaga = await pagar('1,00');
  assert.equal(depoisDePaga.status, 400);
  assert.equal(depoisDePaga.corpo.erro, 'Esta nota já está totalmente paga.');
});

test('cancelamento: só o admin pode, e nota cancelada não recebe pagamento', async () => {
  const { corpo: nota } = await criarNota({ numero: 'T-CANCELAR' });

  const peloOperador = await pedir('PATCH', `/api/notas/${nota.id}/cancelar`, { token: tokenOperador });
  assert.equal(peloOperador.status, 403);

  const peloAdmin = await pedir('PATCH', `/api/notas/${nota.id}/cancelar`, { token: tokenAdmin });
  assert.equal(peloAdmin.status, 200);
  assert.equal((await statusDa('T-CANCELAR')).status, 'cancelada');

  const pagamento = await pedir('POST', `/api/notas/${nota.id}/pagamentos`, {
    token: tokenAdmin,
    corpo: { valor: '10,00', data_pagamento: diasAPartirDeHoje(0) },
  });
  assert.equal(pagamento.status, 400);
});

test('painel soma exatamente os saldos das notas em aberto', async () => {
  const { corpo: notas } = await pedir('GET', '/api/notas', { token: tokenAdmin });
  const esperado = notas
    .filter((nota) => ['em_aberto', 'a_vencer', 'vencida'].includes(nota.status))
    .reduce((soma, nota) => soma + nota.saldo_centavos, 0);

  const { corpo: painel } = await pedir('GET', '/api/painel', { token: tokenAdmin });
  assert.equal(painel.total_a_receber_centavos, esperado);
});

test('cliente com notas não pode ser excluído', async () => {
  const { status } = await pedir('DELETE', `/api/clientes/${clienteId}`, { token: tokenAdmin });
  assert.equal(status, 409);
});