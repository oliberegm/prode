# ⚽ Prode App

Aplicación de **pronósticos deportivos** construida con React + Vite. Permite a los usuarios registrarse, verificar su correo, iniciar sesión y gestionar sus pronósticos y grupos.

---

## 🚀 Stack tecnológico

| Tecnología | Versión | Rol |
|---|---|---|
| [React](https://react.dev) | 19 | UI / componentes |
| [Vite](https://vite.dev) | 8 | Bundler / dev server |
| [Tailwind CSS](https://tailwindcss.com) | 4 | Estilos (via `@tailwindcss/vite`) |
| [React Router DOM](https://reactrouter.com) | 7 | Navegación / rutas protegidas |

---

## 📁 Estructura del proyecto

```
prode/
├── .env.example                 # Variables de entorno (copiar a .env)
├── vite.config.js               # Config de Vite + Tailwind plugin
└── src/
    ├── main.jsx                 # Entry point de React
    ├── App.jsx                  # Router principal + rutas protegidas
    ├── index.css                # Tailwind v4 + design tokens + .glass
    │
    ├── context/
    │   └── AuthContext.jsx      # Estado global de autenticación
    │
    ├── components/
    │   ├── PrivateRoute.jsx     # Guard para rutas privadas
    │   ├── AdminRoute.jsx       # Guard para rutas de administración
    │   └── Navbar.jsx           # Barra de navegación
    │
    ├── pages/
    │   ├── LoginPage.jsx        # Inicio de sesión
    │   ├── RegisterPage.jsx     # Registro de usuario
    │   ├── VerifyEmailPage.jsx  # Verificación de correo (OTP 6 dígitos)
    │   ├── ForgotPasswordPage.jsx # Recuperación de contraseña
    │   ├── DashboardPage.jsx    # Panel principal (privado)
    │   ├── GruposPage.jsx       # Gestión de grupos (privado)
    │   ├── PronosticosPage.jsx  # Carga de pronósticos (privado)
    │   └── AdminPage.jsx        # Panel de administración (privado, admin)
    │
    ├── hooks/
    │   └── usePronosticos.js    # Hook para gestión de pronósticos
    │
    └── services/
        ├── authService.js       # Llamadas a la API de autenticación
        └── pronosticosService.js # Llamadas a la API de pronósticos
```

---

## 🗺️ Rutas de la aplicación

### Públicas (sin autenticación)

| Ruta | Página | Descripción |
|---|---|---|
| `/login` | `LoginPage` | Inicio de sesión |
| `/register` | `RegisterPage` | Registro con nombre, email y contraseña |
| `/verify-email` | `VerifyEmailPage` | Verificación de correo con código OTP de 6 dígitos |
| `/forgot-password` | `ForgotPasswordPage` | Recuperación de contraseña por email |

### Privadas (requieren sesión iniciada)

| Ruta | Página | Descripción |
|---|---|---|
| `/dashboard` | `DashboardPage` | Panel con estadísticas del usuario y cards de prodes |
| `/grupos` | `GruposPage` | Listado y creación de grupos |
| `/pronosticos` | `PronosticosPage` | Carga de resultados pronosticados |
| `/admin` | `AdminPage` | Panel administrativo para cargar resultados, torneos y partidos |

> Las rutas privadas están protegidas por `<PrivateRoute>`. La ruta `/admin` está adicionalmente protegida por `<AdminRoute>` que restringe el acceso a usuarios con rol `admin`. Si el usuario no tiene los permisos, es redirigido al dashboard.

---

## 🔐 Flujo de autenticación

```
/register ──→ /verify-email (OTP 6 dígitos) ──→ /login ──→ /dashboard
                                                   ↑
/forgot-password ──────────────────────────────────┘
```

### Estado global (`AuthContext`)

El contexto provee las siguientes funciones:

| Función | Descripción |
|---|---|
| `login(email, password)` | Autentica al usuario |
| `logout()` | Cierra la sesión y limpia el estado |
| `register({ name, email, password })` | Registra un nuevo usuario y genera el OTP |
| `verifyEmail(email, code)` | Valida el código OTP de 6 dígitos |
| `resendCode(email)` | Reenvía el código OTP |
| `forgotPassword(email)` | Inicia el flujo de recuperación de contraseña |
| `rehydrate()` | Restaura la sesión desde `localStorage` al montar la app |

### Sesión demo

**Usuario regular:**
```
Email:    demo@prode.com
Password: demo1234
```

**Usuario administrador (para gestión de torneos y carga de resultados):**
```
Email:    admin@prode.com
Password: Admin2026!
```

---

## 👥 Unirse a Grupos por Código

Para simplificar el registro en grupos, el **Dashboard** incluye una card interactiva de **"Unirse a un grupo"**.
- El usuario ingresa un código alfanumérico (ej: `ABC123XYZ`).
- El sistema valida el código en Supabase, comprueba que el grupo no esté lleno (límite de miembros) y que el usuario no participe ya en él.
- Tras unirse con éxito, el Dashboard se recarga de forma automática e inmediata y redirige al detalle del grupo.

---

## ⚙️ Configuración y variables de entorno

Copiá el archivo de ejemplo y ajustá los valores:

```bash
cp .env.example .env
```

| Variable | Descripción | Default |
|---|---|---|
| `VITE_API_URL` | URL base de la API backend | `http://localhost:3000` |

---

## 🛠️ Comandos disponibles

```bash
# Instalar dependencias
npm install

# Servidor de desarrollo (http://localhost:5173)
npm run dev

# Build de producción
npm run build

# Preview del build
npm run preview

# Linter
npm run lint
```

---

## 🎨 Sistema de diseño

El proyecto usa **Tailwind CSS v4** con design tokens propios definidos en `src/index.css`:

| Token | Valor | Uso |
|---|---|---|
| `--color-primary` | `#6366f1` (indigo-500) | Botones, foco, highlights |
| `--color-secondary` | `#8b5cf6` (violet-500) | Gradientes |
| `--color-accent` | `#f59e0b` (amber-500) | Recuperación de contraseña |
| `--color-bg` | `#0f0f1a` | Fondo global |
| `--color-surface` | `#1a1a2e` | Cards / superficies |

La clase utilitaria `.glass` aplica **glassmorphism** (backdrop-filter + borde translúcido) y está disponible globalmente.

---

## 📦 Conectar con el backend real

1. **Autenticación** → editar `src/services/authService.js` y reemplazar los `fetch` con la URL de tu API.
2. **OTP / Email** → en `src/context/AuthContext.jsx`, buscar los comentarios `// ── LOG para demo` y reemplazar con la llamada al endpoint de envío de correo.
3. **Pronósticos** → editar `src/services/pronosticosService.js` y `src/hooks/usePronosticos.js`.
4. **Sesión** → reemplazar el almacenamiento en `localStorage` por cookies seguras (`httpOnly`) o tokens JWT según la estrategia del backend.
