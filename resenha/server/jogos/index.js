// Todos os jogos, pelo id. Nome e regras curtas estão em `public/js/catalogo.js`.
import { Cao } from './cao.js';
import { Infiltrado } from './infiltrado.js';
import { NaLata } from './na-lata.js';
import { SuaCara } from './sua-cara.js';
import { Telefone } from './telefone.js';

export const MODOS = Object.fromEntries([NaLata, Cao, Infiltrado, SuaCara, Telefone].map((modo) => [modo.id, modo]));
