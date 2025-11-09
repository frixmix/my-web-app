# Wdrożenie na Render.com

## Wymagania

- Konto na Render.com (darmowe)
- Repozytorium Git (GitHub/GitLab/Bitbucket)

## Krok 1: Przygotowanie repozytorium

1. Upewnij się, że wszystkie zmiany są commitowane i wypushowane do repozytorium:
   ```bash
   git add .
   git commit -m "Prepare for deployment"
   git push
   ```

## Krok 2: Utworzenie bazy danych PostgreSQL

1. Zaloguj się do [Render Dashboard](https://dashboard.render.com)
2. Kliknij **"New +"** → **"PostgreSQL"**
3. Skonfiguruj bazę danych:
   - **Name**: `my-web-app-db` (lub dowolna nazwa)
   - **Database**: `myapp_db`
   - **User**: `myapp_user`
   - **Region**: wybierz najbliższy
   - **Plan**: Free (lub wyższy)
4. Kliknij **"Create Database"**
5. Po utworzeniu, skopiuj **"Internal Database URL"** (będzie potrzebny później)

## Krok 3: Uruchomienie migracji bazy danych

1. W Render Dashboard, przejdź do swojej bazy danych
2. Kliknij **"Connect"** → **"External Connection"**
3. Skopiuj **"Connection String"**
4. Lokalnie uruchom migracje:
   ```bash
   # Ustaw zmienną środowiskową
   export DATABASE_URL="postgresql://..."
   
   # Uruchom migracje
   npx prisma migrate deploy
   ```

   **LUB** użyj Render Shell:
   - W Render Dashboard, przejdź do bazy danych
   - Kliknij **"Shell"**
   - Uruchom:
     ```bash
     export DATABASE_URL="postgresql://..."
     npx prisma migrate deploy
     ```

## Krok 4: Utworzenie Web Service

1. W Render Dashboard, kliknij **"New +"** → **"Web Service"**
2. Połącz swoje repozytorium Git
3. Skonfiguruj serwis:
   - **Name**: `my-web-app` (lub dowolna nazwa)
   - **Environment**: `Node`
   - **Region**: wybierz ten sam co baza danych
   - **Branch**: `main` (lub `master`)
   - **Root Directory**: pozostaw puste (lub `.` jeśli potrzebne)
   - **Build Command**: 
     ```bash
     npm install && npx prisma generate && npm run build
     ```
   - **Start Command**: 
     ```bash
     npm start
     ```

## Krok 5: Konfiguracja zmiennych środowiskowych

W ustawieniach Web Service, dodaj następujące zmienne środowiskowe:

### Wymagane zmienne:

1. **DATABASE_URL**
   - W Render Dashboard, przejdź do swojej bazy danych PostgreSQL
   - Kliknij **"Connect"** → **"Internal Database URL"**
   - Skopiuj connection string
   - W ustawieniach Web Service, dodaj:
     - Key: `DATABASE_URL`
     - Value: skopiowany connection string

2. **NEXTAUTH_SECRET**
   - Wygeneruj bezpieczny secret (minimum 32 znaki):
     ```bash
     openssl rand -base64 32
     ```
   - W ustawieniach Web Service, dodaj:
     - Key: `NEXTAUTH_SECRET`
     - Value: wygenerowany secret

3. **NEXTAUTH_URL**
   - Po pierwszym wdrożeniu, Render przypisze URL (np. `https://my-web-app.onrender.com`)
   - W ustawieniach Web Service, dodaj:
     - Key: `NEXTAUTH_URL`
     - Value: `https://your-app-name.onrender.com` (zastąp swoją nazwą)

4. **NODE_ENV**
   - Key: `NODE_ENV`
   - Value: `production`

## Krok 6: Wdrożenie

1. Po skonfigurowaniu wszystkich zmiennych, Render automatycznie rozpocznie build
2. Możesz śledzić postęp w zakładce **"Logs"**
3. Po zakończeniu builda, aplikacja będzie dostępna pod adresem: `https://your-app-name.onrender.com`

## Krok 7: Uruchomienie migracji po wdrożeniu

Po pierwszym wdrożeniu, musisz uruchomić migracje bazy danych:

1. W Render Dashboard, przejdź do swojego Web Service
2. Kliknij **"Shell"**
3. Uruchom:
   ```bash
   npx prisma migrate deploy
   ```

## Rozwiązywanie problemów

### Błąd: "Prisma Client not generated"
- Upewnij się, że `npx prisma generate` jest w build command

### Błąd: "Database connection failed"
- Sprawdź czy `DATABASE_URL` używa **Internal Database URL** (nie External)
- Upewnij się, że baza danych jest w tym samym regionie co Web Service

### Błąd: "NEXTAUTH_SECRET is not set"
- Sprawdź czy zmienna środowiskowa `NEXTAUTH_SECRET` jest ustawiona
- Upewnij się, że ma minimum 32 znaki

### Aplikacja nie startuje
- Sprawdź logi w Render Dashboard
- Upewnij się, że wszystkie zmienne środowiskowe są ustawione
- Sprawdź czy migracje zostały uruchomione

## Automatyczne wdrożenia

Render automatycznie wdraża aplikację przy każdym pushu do głównej gałęzi (main/master).

## Aktualizacja aplikacji

1. Wprowadź zmiany lokalnie
2. Commit i push:
   ```bash
   git add .
   git commit -m "Update"
   git push
   ```
3. Render automatycznie zbuduje i wdroży nową wersję

## Uwagi

- **Free plan**: Aplikacja może "zasypiać" po 15 minutach nieaktywności (pierwsze załadowanie może być wolne)
- **Database**: Free plan ma limit 90 dni, potem trzeba zapłacić lub wyeksportować dane
- **Build time**: Free plan ma limit czasu builda (może być problematyczne dla dużych projektów)

