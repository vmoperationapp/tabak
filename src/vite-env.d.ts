/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

declare const __APP_VERSION__: string;
declare const __ORT_VERSION__: string;
/** Mağaza uygulaması derlemesi mi (vite build --mode native)? Web derlemesinde false olduğu için ilgili kod pakete girmez. */
declare const __NATIVE__: boolean;
