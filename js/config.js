/* Configurações gerais, Supabase, gêneros e catálogo base de missões */

/* =========================================================================
   CONFIGURAÇÃO PARA PUBLICAÇÃO NO GITHUB PAGES + SUPABASE
   -------------------------------------------------------------------------
   1. Crie um projeto gratuito em https://supabase.com
   2. Execute o arquivo supabase_schema.sql no SQL Editor do Supabase
   3. Preencha as 3 linhas abaixo com os dados do seu projeto
   Enquanto SUPABASE_URL ficar vazio (""), o site roda em Modo Demonstração
   local no navegador para você testar tudo livremente.
   ========================================================================= */
const CONFIG = {
  SUPABASE_URL: "https://ipqqqztupuublfmtnvnx.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_M6p1N1WpEleT9KB5Dfw2Cw_ewq4gXoD",
  MODERATOR_EMAIL: "davi.dallastella@gmail.com"
};

const USE_SUPABASE = Boolean(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);
const STORAGE_KEY = "clube_resenhas_demo_v1";

const COVER_GRADIENTS = [
  "linear-gradient(135deg, #2C3E50 0%, #B44B2A 100%)",
  "linear-gradient(135deg, #234E47 0%, #5B8C7A 100%)",
  "linear-gradient(135deg, #4A2545 0%, #9E4770 100%)",
  "linear-gradient(135deg, #3D315B 0%, #70587C 100%)",
  "linear-gradient(135deg, #5C3D2E 0%, #B87D14 100%)"
];

function defaultDemoData() {
  return {
    currentUserId: "u_mod",
    profiles: [
      {
        id: "u_mod",
        email: CONFIG.MODERATOR_EMAIL,
        display_name: "Moderação do Clube",
        bio: "Curadoria oficial das leituras do mês.",
        is_moderator: true
      },
      {
        id: "u_clara",
        email: "clara@leitores.com",
        display_name: "Clara Mendes",
        bio: "Apaixonada por literatura brasileira, ficção especulativa e cafés longos.",
        is_moderator: false
      },
      {
        id: "u_rafael",
        email: "rafael@leitores.com",
        display_name: "Rafael Duarte",
        bio: "Lendo um clássico por mês e dando nota 11 só para livros inesquecíveis.",
        is_moderator: false
      }
    ],
    books: [
      {
        id: "b_1",
        title: "Dom Casmurro",
        author: "Machado de Assis",
        publisher: "Garnier",
        pages: 256,
        genre: "Clássico Brasileiro",
        cover_url: "",
        gradient: COVER_GRADIENTS[0],
        synopsis: "Bentinho narra sua própria história e o ciúme que consome sua relação com Capitu. Um convite para debater narrador não confiável, ironia machadiana e os detalhes que mudam a cada releitura.",
        created_at: "2026-11-28T18:00:00Z"
      },
      {
        id: "b_2",
        title: "Duna",
        author: "Frank Herbert",
        publisher: "Aleph",
        pages: 680,
        genre: "Ficção Científica",
        cover_url: "",
        gradient: COVER_GRADIENTS[4],
        synopsis: "Em Arrakis, o único planeta onde se produz a especiaria melange, política, ecologia e religião colidem na jornada de Paul Atreides. Vale o selo raro de nota 11?",
        created_at: "2026-12-03T15:30:00Z"
      },
      {
        id: "b_3",
        title: "Torto Arado",
        author: "Itamar Vieira Junior",
        publisher: "Todavia",
        pages: 264,
        genre: "Romance Contemporâneo",
        cover_url: "",
        gradient: COVER_GRADIENTS[1],
        synopsis: "Nas profundezas do sertão baiano, as irmãs Bibiana e Belonísia têm suas vidas marcadas por um acidente na infância e pela luta por terra, voz e dignidade.",
        created_at: "2026-12-07T20:10:00Z"
      }
    ],
    ratings: [
      { book_id: "b_1", user_id: "u_clara", score: 11 },
      { book_id: "b_1", user_id: "u_rafael", score: 9 },
      { book_id: "b_2", user_id: "u_rafael", score: 11 },
      { book_id: "b_2", user_id: "u_clara", score: 8 },
      { book_id: "b_3", user_id: "u_clara", score: 10 }
    ],
    userBooks: [],
    schedule: [],
    comments: [
      {
        id: "c_1",
        book_id: "b_1",
        user_id: "u_clara",
        parent_id: null,
        body: "Reler Machado depois de adulta muda tudo: fica evidente o quanto o Bentinho manipula cada cena para convencer o leitor. Dei 11 sem pensar duas vezes!",
        created_at: "2026-11-29T14:20:00Z"
      },
      {
        id: "c_2",
        book_id: "b_1",
        user_id: "u_rafael",
        parent_id: "c_1",
        body: "Concordo demais! A cena do espelho e o jeito como ele interrompe o próprio relato entregam a obsessão dele.",
        created_at: "2026-11-29T19:05:00Z"
      },
      {
        id: "c_3",
        book_id: "b_2",
        user_id: "u_rafael",
        parent_id: null,
        body: "A construção de mundo de Arrakis é absurda. O ritmo no começo exige paciência, mas a partir da metade vira uma obra-prima absoluta.",
        created_at: "2026-12-04T21:15:00Z"
      },
      {
        id: "c_4",
        book_id: "b_3",
        user_id: "u_clara",
        parent_id: null,
        body: "Escrita poética e cortante ao mesmo tempo. A transição das vozes narrativas me prendeu até a última página.",
        created_at: "2026-12-08T11:40:00Z"
      }
    ]
  };
}

const SHORT_MONTHS_PT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

const KNOWN_COLLECTIBLE_PLURALS = {
  moeda: "Moedas",
  selo: "Selos",
  medalha: "Medalhas",
  adesivo: "Adesivos",
  trofeu: "Troféus",
  "troféu": "Troféus",
  botton: "Bottons",
  pin: "Pins",
  insignia: "Insígnias",
  "insígnia": "Insígnias",
  carta: "Cartas",
  chapeu: "Chapéus",
  "chapéu": "Chapéus"
};

const CLUB_GENRES = [
  "Fantasia",
  "Ficção",
  "Romance",
  "Horror/Terror",
  "Suspense",
  "Ficção Científica",
  "Clássico",
  "Filosofia",
  "Mangá/Quadrinhos",
  "Poesia",
  "Infantil",
  "Mitologia",
  "Psicologia",
  "Des. Pessoal",
  "Política",
  "História",
  "Conto",
  "Biografia",
  "Ciência",
  "Outros"
];

const DEFAULT_PAGE_MISSIONS = [
  { key: "pag_500", title: "Leitor Iniciante", desc: "Leia 500 páginas", metric: "paginas", target: 500, collectible_name: "Medalha Leitor Iniciante" },
  { key: "pag_1000", title: "Leitor Novato", desc: "Leia 1.000 páginas", metric: "paginas", target: 1000, collectible_name: "Medalha Leitor Novato" },
  { key: "pag_1500", title: "Leitor Aprendiz", desc: "Leia 1.500 páginas", metric: "paginas", target: 1500, collectible_name: "Medalha Leitor Aprendiz" },
  { key: "pag_2000", title: "Leitor Praticante", desc: "Leia 2.000 páginas", metric: "paginas", target: 2000, collectible_name: "Medalha Leitor Praticante" },
  { key: "pag_5000", title: "Leitor Veterano", desc: "Leia 5.000 páginas", metric: "paginas", target: 5000, collectible_name: "Medalha Leitor Veterano" },
  { key: "pag_10000", title: "Leitor Especialista", desc: "Leia 10.000 páginas", metric: "paginas", target: 10000, collectible_name: "Medalha Leitor Especialista" },
  { key: "pag_20000", title: "Leitor Mestre", desc: "Leia 20.000 páginas", metric: "paginas", target: 20000, collectible_name: "Medalha Leitor Mestre" },
  { key: "pag_50000", title: "Leitor Herói", desc: "Leia 50.000 páginas", metric: "paginas", target: 50000, collectible_name: "Medalha Leitor Herói" },
  { key: "pag_100000", title: "Leitor ????", desc: "Leia 100.000 páginas", metric: "paginas", target: 100000, collectible_name: "Medalha Leitor ????" }
];

const DEFAULT_BOOK_MISSIONS = [
  { key: "liv_1", title: "O Primeiro de Muitos", desc: "Leia 1 livro", metric: "livros_total", target: 1, collectible_name: "Medalha 1° Livro" },
  { key: "liv_5", title: "Intusiasta", desc: "Leia 5 livros", metric: "livros_total", target: 5, collectible_name: "Medalha Já foram 5" },
  { key: "liv_10", title: "Uma Dezena", desc: "Leia 10 livros", metric: "livros_total", target: 10, collectible_name: "Medalha Uma Dezena" },
  { key: "liv_20", title: "Agora já é rotina", desc: "Leia 20 livros", metric: "livros_total", target: 20, collectible_name: "Medalha Só Foram 20" },
  { key: "liv_30", title: "Devorador de Livros", desc: "Leia 30 livros", metric: "livros_total", target: 30, collectible_name: "Medalha Só Foram 30" },
  { key: "liv_50", title: "Meia Centena", desc: "Leia 50 livros", metric: "livros_total", target: 50, collectible_name: "Medalha Meia Centena" },
  { key: "liv_75", title: "Quase 100", desc: "Leia 75 livros", metric: "livros_total", target: 75, collectible_name: "Medalha Falta Pouco" },
  { key: "liv_100", title: "Viciado", desc: "Leia 100 livros", metric: "livros_total", target: 100, collectible_name: "Medalha Viciado" }
];
