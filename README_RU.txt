ATELIER LUNA CLOUD — облачная HTML-версия

Что это:
- Интерфейс остаётся обычной HTML-страницей.
- ИИ работает через Gemini API в интернете.
- API-ключ хранится только как секрет Cloudflare Worker/Pages Functions и не попадает в HTML.
- Никаких локальных моделей, Ollama, Node.js или чтения файлов компьютера для работы сайта.
- История текущего диалога хранится в памяти открытой вкладки; после перезагрузки страницы очищается.

Публикация (один раз):
1. Создай аккаунт на https://dash.cloudflare.com/ и открой Workers & Pages → Create → Pages.
2. Для поддержки серверной функции /api/chat используй Git-интеграцию или Wrangler Pages deploy (обычная загрузка только HTML-файла не подходит). Для Git: создай репозиторий, положи в него все файлы этой папки и подключи его в Cloudflare Pages.
3. В настройках Pages проекта открой Settings → Variables and Secrets → Add → Secret.
4. Добавь два секрета:
   - GEMINI_API_KEY — ключ из https://aistudio.google.com/apikey
   - LUNA_ACCESS_CODE — придумай длинный личный пароль, который вводится в окне Луны.
   Сохрани и сделай redeploy.
5. Открой адрес проекта *.pages.dev. Проверка: адрес /api/health должен показать configured:true.

Если используешь Wrangler CLI:
- Установи Node.js и выполни в каталоге проекта:
  npx wrangler pages deploy . --project-name atelier-luna-cloud
- Добавь секрет для Pages Functions:
  npx wrangler pages secret put GEMINI_API_KEY --project-name atelier-luna-cloud
  npx wrangler pages secret put LUNA_ACCESS_CODE --project-name atelier-luna-cloud
  (введи значения по запросу; затем повторно выполни deploy при необходимости)

Модели в интерфейсе:
- gemini-2.5-flash
- gemini-2.5-flash-lite
Доступность бесплатного тарифа, лимиты и доступные модели определяются Google AI Studio для твоего проекта и могут меняться. Бесплатный тариф не означает безлимитное использование.

ВАЖНО:
- Не вставляй API-ключ или код доступа в index.html и не публикуй их в репозитории. Код доступа защищает бесплатную квоту от посторонних посетителей.
- Бесплатный тариф Gemini может обрабатывать запросы в соответствии с условиями Google; не отправляй личные или конфиденциальные данные.
- Эта сборка включает облачный текстовый чат. Старый OpenAI Realtime голосовой режим удалён, чтобы приложение не делало платных запросов OpenAI. Голосовой режим можно добавить отдельно через доступный облачный сервис.
