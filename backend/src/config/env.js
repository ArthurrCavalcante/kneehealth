// Carregar variáveis de ambiente ANTES de qualquer outro módulo
// Isso é necessário porque ES Modules inicializam os imports antes de
// qualquer código ser executado no módulo importador.
import 'dotenv/config';
