// 343456 → "R$ 3.434,56"
export function dinheiro(centavos) {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// "2026-12-17" → "17/12/2026"
export function data(texto) {
  const [ano, mes, dia] = texto.split('-');
  return `${dia}/${mes}/${ano}`;
}