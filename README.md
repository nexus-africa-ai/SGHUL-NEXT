 SGHUL Next Generation
 Sistema de Gestão de Horários da Universidade Licungo

**Projecto de modernização e reconstrução do Sistema de Gestão de Horários da Universidade Licungo.**

    1. Sobre o projecto

O SGHUL Next Generation é uma plataforma web desenvolvida para modernizar a gestão académica e a elaboração de horários da Universidade Licungo.

O sistema permite gerir a estrutura académica, administrar utilizadores e permissões, organizar a disponibilidade dos docentes, gerar horários automaticamente, validar conflitos e gerir a publicação dos horários.

O projecto foi desenvolvido com uma arquitectura moderna, separando o frontend do backend e utilizando uma API REST para a comunicação entre os componentes.

    2. Objectivos

- Modernizar o processo de elaboração e gestão de horários.
- Automatizar a geração de horários académicos.
- Reduzir conflitos entre docentes, turmas e salas.
- Melhorar a administração dos recursos académicos.
- Garantir controlo de acesso através de perfis e permissões.
- Facilitar a consulta e publicação dos horários.

    3. Principais funcionalidades

    Gestão académica
- Departamentos.
- Cursos.
- Docentes.
- Disciplinas.
- Turmas.
- Salas.
- Semestres.
- Períodos horários.
- Atribuições académicas.
- Disponibilidade dos docentes.

    Gestão de utilizadores
- Autenticação e encerramento de sessão.
- Gestão de utilizadores.
- Perfis e permissões.
- Controlo de sessões.
- Recuperação e alteração de palavras-passe.

    Gestão inteligente de horários
- Geração automática de horários.
- Detecção de conflitos.
- Validação de disponibilidade dos docentes.
- Verificação de ocupação e capacidade das salas.
- Consulta do calendário académico.
- Gestão de versões e publicações.

    Administração e relatórios
- Painel de controlo.
- Indicadores estatísticos.
- Registos de auditoria.
- Relatórios.
- Exportação de documentos.
- Configurações institucionais.

    4. Tecnologias utilizadas

| Componente | Tecnologia |
|---|---|
| Frontend | React 19 |
| Linguagem frontend | TypeScript |
| Ferramenta de construção | Vite |
| Estilização | Tailwind CSS |
| Componentes UI | shadcn/ui |
| Backend | Laravel 13 |
| Linguagem backend | PHP 8.5 |
| Base de dados | MariaDB |
| Autenticação | Laravel Sanctum |
| API | REST API |
| Documentação API | OpenAPI |
| Testes backend | PHPUnit |

    5. Estrutura do projecto

SGHUL-NEXT/
│
├── backend/
│   ├── app/
│   ├── bootstrap/
│   ├── config/
│   ├── database/
│   │   ├── migrations/
│   │   └── seeders/
│   ├── public/
│   ├── resources/
│   ├── routes/
│   ├── tests/
│   ├── composer.json
│   └── artisan
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── contexts/
│   │   ├── pages/
│   │   ├── services/
│   │   └── types/
│   ├── tests/
│   └── package.json
│
├── docs/
│   ├── openapi.yaml
│   ├── instalacao.md
│   ├── INSTALACAO_PRODUCAO.md
│   └── relatórios técnicos
│
├── .env.example
├── .gitignore
└── README.md

    6. Requisitos de instalação

- PHP 8.3 ou superior, com extensões necessárias ao Laravel.
- Composer.
- Node.js.
- npm.
- MariaDB ou MySQL compatível.
- Servidor web Apache ou Nginx.

    7. Instalação

    7.1. Clonar o projecto

git clone REPOSITORIO_GITHUB
cd SGHUL-NEXT

    7.2. Configurar o backend

cd backend
composer install

Criar o ficheiro `.env` a partir do exemplo:

copy .env.example .env

Configurar as credenciais da base de dados no `.env`.

Gerar a chave da aplicação:

php artisan key:generate

Executar as migrações apenas numa base de dados nova:

php artisan migrate

    7.3. Configurar o frontend

cd ../frontend
npm install

Criar o ficheiro `.env` com base no `.env.example` e configurar o endereço da API.

    7.4. Executar o sistema

Backend:

cd backend
php artisan serve

Frontend, num segundo terminal:

cd frontend
npm run dev

O frontend e o backend devem estar configurados para comunicar através do endereço correcto da API.

    8. Base de dados

O sistema utiliza MariaDB/MySQL.

A estrutura da base de dados é gerida através das migrações Laravel localizadas em:

backend/database/migrations/

A documentação da instalação e migração encontra-se na pasta `docs/`.

A cópia de segurança SQL para distribuição deve ser disponibilizada separadamente, com autorização para partilha dos respectivos dados.

    9. Segurança

- Autenticação através de Laravel Sanctum.
- Controlo de acesso baseado em perfis e permissões.
- Protecção de rotas da API.
- Registo de actividades relevantes.
- Validação de dados.
- Credenciais armazenadas em ficheiros de ambiente.
- Ficheiros `.env`, cópias de segurança e dependências locais excluídos do repositório.

**Nunca publicar credenciais reais ou dados académicos e pessoais sem autorização institucional.**

    10. Testes

Backend:

cd backend
php vendor/bin/phpunit

Frontend:

cd frontend
npm run lint
npm run build

    11. Documentação

A documentação técnica encontra-se na pasta `docs/`, incluindo:

- Instruções de instalação.
- Configuração do servidor.
- Migração da base de dados.
- Contrato OpenAPI.
- Relatórios técnicos.
- Documentação de testes.

    12. Estado do projecto

O SGHUL Next Generation possui módulos de autenticação, administração, gestão académica, dashboard, geração inteligente de horários, consulta, validação e publicação.

A disponibilização em ambiente institucional de produção depende da configuração do servidor, da base de dados e dos procedimentos de implantação e validação.

    13. Instituição

**Universidade Licungo**  
Sistema de Gestão de Horários — SGHUL Next Generation.


*Documento de apresentação técnica do projecto.*