// Links supabase
const SUPABASE_URL = "https://ytcdourojywrroludqwf.supabase.co";
const SUPABASE_KEY = "sb_publishable_OZiWx3KWbD521mga6DpGPw__7fWTxa_";

let banco;               
let receitas = [];
let despesas = [];
let pagamentos = [];

const porId = (id) => document.getElementById(id);

function moeda(valor) {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function hoje() {
  const d = new Date();
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mes}-${dia}`;
}

function dataBR(data) {
  return data.split("-").reverse().join("/");
}

function numeroMes(data) {
  const [ano, mes] = data.split("-").map(Number);
  return ano * 12 + mes;
}

function dataNoMes(dataOriginal, mesEscolhido) {
  const [ano, mes] = mesEscolhido.split("-").map(Number);
  const ultimoDia = new Date(ano, mes, 0).getDate();
  const dia = Math.min(Number(dataOriginal.slice(8, 10)), ultimoDia);
  return `${mesEscolhido}-${String(dia).padStart(2, "0")}`;
}

function apareceNoMes(item, mesEscolhido) {
  const distancia = numeroMes(mesEscolhido) - numeroMes(item.data_inicio);

  if (distancia < 0) return false;
  if (item.tipo === "unica") return distancia === 0;
  if (item.tipo === "parcelada") return distancia < item.parcelas;

  return !item.data_fim || numeroMes(mesEscolhido) <= numeroMes(item.data_fim);
}

function mostrarAviso(texto) {
  porId("aviso").textContent = texto;
  porId("aviso").hidden = !texto;
}

async function carregarDados() {
  const respostas = await Promise.all([
    banco.from("receitas").select("*").order("data_inicio"),
    banco.from("despesas").select("*").order("data_inicio"),
    banco.from("pagamentos").select("*")
  ]);

  for (const resposta of respostas) {
    if (resposta.error) {
      mostrarAviso("Erro ao carregar os dados: " + resposta.error.message);
      return;
    }
  }

  [receitas, despesas, pagamentos] = respostas.map((r) => r.data);
  mostrarAviso("");
  atualizarTela();
}

async function salvar(operacao) {
  const { error } = await operacao;

  if (error) {
    mostrarAviso("Não foi possível salvar: " + error.message);
    return false;
  }

  await carregarDados();
  return true;
}

function criarCelula(linha, texto, classe) {
  const td = document.createElement("td");
  td.textContent = texto;
  if (classe) td.className = classe;
  linha.append(td);
  return td;
}

function criarBotao(area, texto, classe, aoClicar) {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.textContent = texto;
  botao.className = classe;
  botao.addEventListener("click", aoClicar);
  area.append(botao);
}

function botoesDeRemocao(area, tabela, item, mesEscolhido) {
  if (item.tipo === "fixa" && !item.data_fim) {
    criarBotao(area, "Encerrar", "secundario", () => {
      if (confirm(`"${item.descricao}" deixará de aparecer depois deste mês. Confirma?`)) {
        const fim = dataNoMes(item.data_inicio, mesEscolhido);
        salvar(banco.from(tabela).update({ data_fim: fim }).eq("id", item.id));
      }
    });
  }

  criarBotao(area, "Excluir", "excluir", () => {
    if (confirm(`Excluir "${item.descricao}" de TODOS os meses?`)) {
      salvar(banco.from(tabela).delete().eq("id", item.id));
    }
  });
}

function linhaVazia(corpo, colunas, texto) {
  const tr = document.createElement("tr");
  criarCelula(tr, texto).colSpan = colunas;
  corpo.append(tr);
}

function mostrarReceitas(lista, mesEscolhido) {
  const corpo = porId("listaReceitas");
  corpo.innerHTML = "";

  if (lista.length === 0) linhaVazia(corpo, 5, "Nenhuma receita neste mês.");

  for (const receita of lista) {
    const tr = document.createElement("tr");
    criarCelula(tr, receita.descricao);
    criarCelula(tr, receita.tipo === "fixa" ? "Fixa" : "Única");
    criarCelula(tr, dataBR(dataNoMes(receita.data_inicio, mesEscolhido)));
    criarCelula(tr, moeda(Number(receita.valor)));

    const acoes = document.createElement("div");
    acoes.className = "acoes";
    botoesDeRemocao(acoes, "receitas", receita, mesEscolhido);
    criarCelula(tr, "").append(acoes);
    corpo.append(tr);
  }
}

function descreverTipo(despesa, mesEscolhido) {
  if (despesa.tipo === "fixa") return "Fixo";
  if (despesa.tipo === "unica") return "Único";

  const atual = numeroMes(mesEscolhido) - numeroMes(despesa.data_inicio) + 1;
  return `Parcela ${atual} de ${despesa.parcelas}`;
}

function buscarPagamento(despesaId, mesEscolhido) {
  return pagamentos.find((p) => p.despesa_id === despesaId && p.mes === `${mesEscolhido}-01`);
}

function mostrarDespesas(lista, mesEscolhido) {
  const corpo = porId("listaDespesas");
  corpo.innerHTML = "";

  if (lista.length === 0) linhaVazia(corpo, 6, "Nenhum débito neste mês.");

  lista.sort((a, b) =>
    dataNoMes(a.data_inicio, mesEscolhido).localeCompare(dataNoMes(b.data_inicio, mesEscolhido)));

  for (const despesa of lista) {
    const vencimento = dataNoMes(despesa.data_inicio, mesEscolhido);
    const pagamento = buscarPagamento(despesa.id, mesEscolhido);

    const tr = document.createElement("tr");
    criarCelula(tr, despesa.descricao);
    criarCelula(tr, descreverTipo(despesa, mesEscolhido));
    criarCelula(tr, dataBR(vencimento));
    criarCelula(tr, moeda(Number(despesa.valor)));

    if (pagamento) {
      criarCelula(tr, "Pago em " + dataBR(pagamento.data_pagamento), "pago");
    } else if (vencimento < hoje()) {
      criarCelula(tr, "Vencido", "vencido");
    } else {
      criarCelula(tr, vencimento === hoje() ? "Vence hoje" : "A vencer", "pendente");
    }

    const acoes = document.createElement("div");
    acoes.className = "acoes";

    if (pagamento) {
      criarBotao(acoes, "Desfazer", "secundario", () => {
        salvar(banco.from("pagamentos").delete().eq("id", pagamento.id));
      });
    } else {
      const campoData = document.createElement("input");
      campoData.type = "date";
      campoData.value = hoje();
      campoData.setAttribute("aria-label", "Data do pagamento");
      acoes.append(campoData);

      criarBotao(acoes, "Pagar", "", () => {
        if (!campoData.value) return mostrarAviso("Informe a data do pagamento.");
        salvar(banco.from("pagamentos").insert({
          despesa_id: despesa.id,
          mes: `${mesEscolhido}-01`,
          data_pagamento: campoData.value
        }));
      });
    }

    botoesDeRemocao(acoes, "despesas", despesa, mesEscolhido);
    criarCelula(tr, "").append(acoes);
    corpo.append(tr);
  }
}

function somar(lista) {
  return lista.reduce((total, item) => total + Math.round(item.valor * 100), 0) / 100;
}

function atualizarTela() {
  const mesEscolhido = porId("mes").value;
  if (!mesEscolhido) return;

  const receitasDoMes = receitas.filter((r) => apareceNoMes(r, mesEscolhido));
  const despesasDoMes = despesas.filter((d) => apareceNoMes(d, mesEscolhido));
  const naoPagas = despesasDoMes.filter((d) => !buscarPagamento(d.id, mesEscolhido));

  const totalReceitas = somar(receitasDoMes);
  const totalDespesas = somar(despesasDoMes);
  const sobra = Math.round((totalReceitas - totalDespesas) * 100) / 100;

  porId("totalReceitas").textContent = moeda(totalReceitas);
  porId("totalDespesas").textContent = moeda(totalDespesas);
  porId("faltaPagar").textContent = moeda(somar(naoPagas));
  porId("sobra").textContent = moeda(sobra);
  porId("sobra").className = sobra < 0 ? "negativo" : "positivo";

  mostrarReceitas(receitasDoMes, mesEscolhido);
  mostrarDespesas(despesasDoMes, mesEscolhido);
}

function ajustarCampos() {
  const tipo = porId("desTipo").value;
  porId("campoParcelas").hidden = tipo !== "parcelada";
  porId("rotuloValor").textContent =
    tipo === "parcelada" ? "Valor de cada parcela (R$)" :
    tipo === "fixa" ? "Valor mensal (R$)" : "Valor (R$)";
}

async function enviarFormulario(evento, tabela, registro) {
  evento.preventDefault();
  const formulario = evento.target;
  const botao = formulario.querySelector("button");

  botao.disabled = true; 
  const deuCerto = await salvar(banco.from(tabela).insert(registro));
  botao.disabled = false;

  if (deuCerto) {
    formulario.reset();
    ajustarCampos();
  }
}

document.addEventListener("DOMContentLoaded", function () {
  porId("mes").value = hoje().slice(0, 7);

  if (SUPABASE_URL.startsWith("COLE_") || SUPABASE_KEY.startsWith("COLE_")) {
    mostrarAviso("Configure a URL e a chave do Supabase no início do arquivo script.js.");
    for (const botao of document.querySelectorAll("form button")) botao.disabled = true;
    return;
  }

  banco = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  porId("mes").addEventListener("change", atualizarTela);
  porId("desTipo").addEventListener("change", ajustarCampos);

  porId("formReceita").addEventListener("submit", (evento) => {
    enviarFormulario(evento, "receitas", {
      descricao: porId("recDescricao").value.trim(),
      valor: Number(porId("recValor").value),
      tipo: porId("recTipo").value,
      data_inicio: porId("recData").value
    });
  });

  porId("formDespesa").addEventListener("submit", (evento) => {
    const tipo = porId("desTipo").value;
    enviarFormulario(evento, "despesas", {
      descricao: porId("desDescricao").value.trim(),
      valor: Number(porId("desValor").value),
      tipo: tipo,
      parcelas: tipo === "parcelada" ? Number(porId("desParcelas").value) : 1,
      data_inicio: porId("desData").value
    });
  });

  carregarDados();
});