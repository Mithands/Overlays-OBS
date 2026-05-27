/**
 * HistoryService - Automatiza el registro del historial de streams
 */
class HistoryService {
    constructor(config, gistService) {
        this.config = config;
        this.gistService = gistService;
        this.isTracking = false;
        this.sessionStartTime = null;
        this.offlineCounter = 0;
        this.MAX_OFFLINE_CHECKS = 5;
    }

    start() {
        console.log('📅 HistoryService: Iniciando monitoreo automático...');
        this.checkStream();
        setInterval(() => this.checkStream(), 60000); // Cada minuto
    }

    async checkStream() {
        const status = await this.getStreamInfo();

        if (status.isOnline) {
            this.offlineCounter = 0;
            if (!this.isTracking) {
                console.log('🔴 Stream detectado (ON). Empezando tracking...');
                this.isTracking = true;
                this.sessionStartTime = Date.now();
            }
            // Guardar título y categoría de la sesión actual
            this.currentTitle = status.title;
            this.currentCategory = status.category;
        } else if (this.isTracking) {
            this.offlineCounter++;
            console.log(`⚫ Stream OFF detectado (${this.offlineCounter}/${this.MAX_OFFLINE_CHECKS})`);
            
            if (this.offlineCounter >= this.MAX_OFFLINE_CHECKS) {
                console.log('🏁 Stream finalizado. Guardando en Historial-stream.json...');
                await this.saveCurrentSession();
                this.isTracking = false;
                this.sessionStartTime = null;
            }
        }
    }

    async getStreamInfo() {
        try {
            const [uptime, title, game] = await Promise.all([
                fetch(`https://decapi.me/twitch/uptime/${this.config.TWITCH_CHANNEL}`).then(r => r.text()),
                fetch(`https://decapi.me/twitch/title/${this.config.TWITCH_CHANNEL}`).then(r => r.text()),
                fetch(`https://decapi.me/twitch/game/${this.config.TWITCH_CHANNEL}`).then(r => r.text())
            ]);

            return {
                isOnline: !uptime.includes('offline'),
                title: title,
                category: game
            };
        } catch (e) {
            return { isOnline: false };
        }
    }

    async saveCurrentSession() {
        const duration = Math.floor((Date.now() - this.sessionStartTime) / 60000);
        if (duration < 1 && !this.config.DEBUG) return;

        const date = new Date().toISOString().split('T')[0];
        const history = await this.gistService.loadFile(this.config.FILENAME) || {};

        history[date] = {
            date: date,
            duration: (history[date]?.duration || 0) + duration,
            category: this.currentCategory,
            title: this.currentTitle,
            count: (history[date]?.count || 0) + 1
        };

        const success = await this.gistService.saveFile(this.config.FILENAME, history);
        if (success) {
            console.log('✅ Historial actualizado con éxito.');
            if (typeof loadRecentStreams === 'function') loadRecentStreams();
        }
    }
}
