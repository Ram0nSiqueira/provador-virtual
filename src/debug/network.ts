export interface NetworkReport {
  origens: string[];
  bloqueiosCsp: { url: string; diretiva: string }[];
}

export class NetworkWatch {
  private readonly origens = new Set<string>();
  private readonly bloqueios: { url: string; diretiva: string }[] = [];
  private observer: PerformanceObserver | null = null;
  private readonly aoViolar = (e: SecurityPolicyViolationEvent) => {
    this.bloqueios.push({ url: e.blockedURI, diretiva: e.violatedDirective });
  };

  start(): void {
    this.origens.add(location.origin);
    try {
      this.observer = new PerformanceObserver((lista) => {
        for (const entrada of lista.getEntries()) {
          this.origens.add(new URL(entrada.name).origin);
        }
      });
      this.observer.observe({ type: 'resource', buffered: true });
    } catch {
      this.observer = null;
    }
    document.addEventListener('securitypolicyviolation', this.aoViolar);
  }

  report(): NetworkReport {
    return { origens: [...this.origens], bloqueiosCsp: this.bloqueios.slice() };
  }

  stop(): void {
    this.observer?.disconnect();
    document.removeEventListener('securitypolicyviolation', this.aoViolar);
  }
}
