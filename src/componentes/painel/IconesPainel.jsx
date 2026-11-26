function BaseIcone({ children, ...props }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

const propsTraco = {
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

export function IconeGrade(props) {
  return (
    <BaseIcone {...props}>
      <rect x="3" y="3" width="7" height="7" rx="2" {...propsTraco} />
      <rect x="14" y="3" width="7" height="7" rx="2" {...propsTraco} />
      <rect x="3" y="14" width="7" height="7" rx="2" {...propsTraco} />
      <rect x="14" y="14" width="7" height="7" rx="2" {...propsTraco} />
    </BaseIcone>
  );
}
export function IconeConversa(props) {
  return (
    <BaseIcone {...props}>
      <path
        d="M20 11.5a8 8 0 0 1-8.5 8 9 9 0 0 1-3.7-.9L3 20l1.5-4.3A8 8 0 1 1 20 11.5Z"
        {...propsTraco}
      />
    </BaseIcone>
  );
}
export function IconeUsuarios(props) {
  return (
    <BaseIcone {...props}>
      <path
        d="M16 20v-1.7a4.3 4.3 0 0 0-4.3-4.3H7.3A4.3 4.3 0 0 0 3 18.3V20M9.5 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM17 4.5a4 4 0 0 1 0 7.2M21 20v-1.7a4.3 4.3 0 0 0-3-4.1"
        {...propsTraco}
      />
    </BaseIcone>
  );
}
export function IconeRelogio(props) {
  return (
    <BaseIcone {...props}>
      <circle cx="12" cy="12" r="9" {...propsTraco} />
      <path d="M12 7v5l3 2" {...propsTraco} />
    </BaseIcone>
  );
}
export function IconeConfirmado(props) {
  return (
    <BaseIcone {...props}>
      <circle cx="12" cy="12" r="9" {...propsTraco} />
      <path d="m8 12 2.5 2.5L16 9" {...propsTraco} />
    </BaseIcone>
  );
}
export function IconePergunta(props) {
  return (
    <BaseIcone {...props}>
      <circle cx="12" cy="12" r="9" {...propsTraco} />
      <path
        d="M9.8 9a2.4 2.4 0 1 1 3.3 2.2c-.7.3-1.1.8-1.1 1.6v.2M12 17h.01"
        {...propsTraco}
      />
    </BaseIcone>
  );
}
export function IconeMenu(props) {
  return (
    <BaseIcone {...props}>
      <path d="M4 7h16M4 12h16M4 17h16" {...propsTraco} />
    </BaseIcone>
  );
}
export function IconeSino(props) {
  return (
    <BaseIcone {...props}>
      <path
        d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM14 20h-4"
        {...propsTraco}
      />
    </BaseIcone>
  );
}
export function IconeConfiguracoes(props) {
  return (
    <BaseIcone {...props}>
      <circle cx="12" cy="12" r="3" {...propsTraco} />
      <path
        d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z"
        {...propsTraco}
      />
    </BaseIcone>
  );
}
export function IconeBusca(props) {
  return (
    <BaseIcone {...props}>
      <circle cx="11" cy="11" r="7" {...propsTraco} />
      <path d="m20 20-3.5-3.5" {...propsTraco} />
    </BaseIcone>
  );
}
export function IconeSetaCima(props) {
  return (
    <BaseIcone {...props}>
      <path d="M12 19V5M5 12l7-7 7 7" {...propsTraco} />
    </BaseIcone>
  );
}
export function IconeSetaBaixo(props) {
  return (
    <BaseIcone {...props}>
      <path d="M12 5v14M19 12l-7 7-7-7" {...propsTraco} />
    </BaseIcone>
  );
}

export function IconeMais(props) {
  return (
    <BaseIcone {...props}>
      <path d="M12 5v14M5 12h14" {...propsTraco} />
    </BaseIcone>
  );
}
export function IconeLapis(props) {
  return (
    <BaseIcone {...props}>
      <path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3Z" {...propsTraco} />
      <path d="m14.5 6.5 3 3" {...propsTraco} />
    </BaseIcone>
  );
}
export function IconeLixeira(props) {
  return (
    <BaseIcone {...props}>
      <path
        d="M4 7h16M10 4h4M6 7l1 13h10l1-13M10 11v5M14 11v5"
        {...propsTraco}
      />
    </BaseIcone>
  );
}
export function IconeHistorico(props) {
  return (
    <BaseIcone {...props}>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1M3.5 4.5V9H8" {...propsTraco} />
      <path d="M12 8v4.2l2.8 1.8" {...propsTraco} />
    </BaseIcone>
  );
}
export function IconeFechar(props) {
  return (
    <BaseIcone {...props}>
      <path d="m6 6 12 12M18 6 6 18" {...propsTraco} />
    </BaseIcone>
  );
}
export function IconeCalendario(props) {
  return (
    <BaseIcone {...props}>
      <rect x="3.5" y="5" width="17" height="16" rx="2.5" {...propsTraco} />
      <path d="M3.5 10h17M8 3v4M16 3v4" {...propsTraco} />
    </BaseIcone>
  );
}

export function IconeSair(props) {
  return (
    <BaseIcone {...props}>
      <path d="M9 20H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h3" {...propsTraco} />
      <path d="m15 16 4-4-4-4" {...propsTraco} />
      <path d="M19 12H9" {...propsTraco} />
    </BaseIcone>
  );
}

export function IconeWhatsApp(props) {
  return (
    <BaseIcone {...props}>
      <path
        d="M3.5 20.5 5 16.3A8.5 8.5 0 1 1 8.2 19.3L3.5 20.5Z"
        {...propsTraco}
      />
      <path
        d="M9 8.5c0 3.3 3.2 6.5 6.5 6.5l1-1.6-2-1-1 1c-1.2-.5-2.4-1.7-2.9-2.9l1-1-1-2L9 8.5Z"
        {...propsTraco}
      />
    </BaseIcone>
  );
}

export function IconeSetaDireita(props) {
  return (
    <BaseIcone {...props}>
      <path d="m9 6 6 6-6 6" {...propsTraco} />
    </BaseIcone>
  );
}

export function IconeLua(props) {
  return (
    <BaseIcone {...props}>
      <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" {...propsTraco} />
    </BaseIcone>
  );
}

export function IconeSol(props) {
  return (
    <BaseIcone {...props}>
      <circle cx="12" cy="12" r="4" {...propsTraco} />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" {...propsTraco} />
    </BaseIcone>
  );
}

export function IconeEnviar(props) {
  return (
    <BaseIcone {...props}>
      <path d="M4.5 12 20 4.5l-7.5 15.5-2-6-6-2Z" {...propsTraco} />
      <path d="m10.5 13.5 9.5-9" {...propsTraco} />
    </BaseIcone>
  );
}
