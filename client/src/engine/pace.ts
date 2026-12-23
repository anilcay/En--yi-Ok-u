/**
 * Kare süresini izler. Oyun belirgin takılıyorsa hafif görünüme geçer;
 * geçiş işe yaramazsa (ör. telefon güç tasarrufunda 30 kareye kilitliyse) eski görünüme döner.
 */
export class Pace {
  private avg = 16;
  private since = 0;
  private before = 0;
  private state: 'full' | 'trial' | 'done' = 'full';
  constructor(private readonly light: (on: boolean) => void) {}
  tick(ms: number): void {
    if (this.state === 'done' || ms > 250) return; // sekme arkadaydı
    this.avg += (ms - this.avg) * 0.03;
    this.since += ms;
    if (this.state === 'full') {
      if (this.avg < 23) this.since = Math.min(this.since, 1500); // ilk saniyelerin yükleme takılmaları sayılmaz
      else if (this.since > 4000) { this.before = this.avg; this.state = 'trial'; this.since = 0; this.light(true); }
    } else if (this.since > 4000) {
      this.state = 'done';
      if (this.avg > this.before * 0.92) this.light(false);
    }
  }
}
