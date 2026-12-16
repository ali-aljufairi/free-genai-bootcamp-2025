export default class DailyFixture {
  static createCallObject(options) {
    return new DailyFixture(options)
  }
  constructor(options) {
    this.options = options
  }
  listeners = new Map()
  iframe() {
    return null
  }
  on(type, callback) {
    this.listeners.set(type, callback)
  }
  async join({ url, token }) {
    window.calls.push({
      method: "call",
      url,
      token,
      microphone:
        this.options.audioSource === window.syntheticMic && this.options.audioSource.readyState === "live",
      video: this.options.videoSource,
      avoidEval: this.options.dailyConfig.avoidEval,
    })
    window.dailyNetwork = (event) => this.listeners.get("network-connection")({ type: "sfu", event })
    const transcript = (role, text, transcriptType) =>
      this.listeners.get("app-message")({
        data: JSON.stringify({ type: "transcript", role, transcript: text, transcriptType }),
      })
    transcript("assistant", "何を見ましたか？", "final")
    transcript("user", "猫を", "partial")
    transcript("user", "猫を見ました。", "final")
  }
  startRemoteParticipantsAudioLevelObserver() {}
  startLocalAudioLevelObserver() {}
  async updateInputSettings() {}
  async destroy() {
    this.listeners.clear()
  }
}
