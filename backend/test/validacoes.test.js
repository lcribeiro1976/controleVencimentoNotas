const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  somenteDigitos,
  cpfValido,
  cnpjValido,
  documentoValido,
  emailValido,
  dataValida,
  paraCentavos,
} = require('../src/validacoes');

test('somenteDigitos tira pontos, traços e barras', () => {
  assert.equal(somenteDigitos('111.444.777-35'), '11144477735');
  assert.equal(somenteDigitos('12.345.678/0001-95'), '12345678000195');
});

test('cpfValido aceita CPFs com dígitos verificadores certos', () => {
  assert.equal(cpfValido('52998224725'), true);
  assert.equal(cpfValido('11144477735'), true);
  assert.equal(cpfValido('12345678909'), true);
});

test('cpfValido recusa CPFs com dígitos verificadores errados', () => {
  assert.equal(cpfValido('12345678900'), false);
  assert.equal(cpfValido('52998224724'), false);
});

test('cnpjValido confere os dígitos do CNPJ', () => {
  assert.equal(cnpjValido('12345678000195'), true);
  assert.equal(cnpjValido('11222333000181'), true);
  assert.equal(cnpjValido('12345678000100'), false);
});

test('documentoValido aceita CPF ou CNPJ, com ou sem pontuação', () => {
  assert.equal(documentoValido('111.444.777-35'), true);
  assert.equal(documentoValido('11.222.333/0001-81'), true);
  assert.equal(documentoValido('123456789000'), false); // 12 dígitos
  assert.equal(documentoValido(''), false);
});

test('emailValido confere o formato do e-mail', () => {
  assert.equal(emailValido('ana@exemplo.com'), true);
  assert.equal(emailValido('ana@exemplo'), false);
  assert.equal(emailValido('ana exemplo.com'), false);
  assert.equal(emailValido(''), false);
});

test('dataValida aceita só datas reais no formato AAAA-MM-DD', () => {
  assert.equal(dataValida('2026-12-18'), true);
  assert.equal(dataValida('2028-02-29'), true);  // 2028 é bissexto
  assert.equal(dataValida('2026-02-29'), false); // 2026 não é
  assert.equal(dataValida('2026-02-30'), false);
  assert.equal(dataValida('18/12/2026'), false);
  assert.equal(dataValida(''), false);
});

test('paraCentavos converte valores em reais para centavos', () => {
  assert.equal(paraCentavos('150,00'), 15000);
  assert.equal(paraCentavos('1.234,56'), 123456);
  assert.equal(paraCentavos('R$ 99,90'), 9990);
  assert.equal(paraCentavos('10.5'), 1050);
  assert.equal(paraCentavos(10.5), 1050);
});

test('paraCentavos devolve NaN para valores que não são número', () => {
  assert.ok(Number.isNaN(paraCentavos('abc')));
  assert.ok(Number.isNaN(paraCentavos('')));
});