class BolBahiAudioProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.bufferSize = options.processorOptions?.bufferSize || 2400;
    this.pending = new Float32Array(this.bufferSize);
    this.offset = 0;
    this.port.onmessage = event => {
      if (event.data?.type !== 'flush') return;
      if (this.offset > 0) {
        const tail = this.pending.slice(0, this.offset);
        this.pending = new Float32Array(this.bufferSize);
        this.offset = 0;
        this.port.postMessage({ type: 'audioData', data: tail.buffer }, [tail.buffer]);
      }
      this.port.postMessage({ type: 'flushComplete' });
    };
  }

  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input?.length) return true;

    let sourceOffset = 0;
    while (sourceOffset < input.length) {
      const size = Math.min(this.bufferSize - this.offset, input.length - sourceOffset);
      this.pending.set(input.subarray(sourceOffset, sourceOffset + size), this.offset);
      this.offset += size;
      sourceOffset += size;
      if (this.offset === this.bufferSize) {
        const packet = this.pending;
        this.pending = new Float32Array(this.bufferSize);
        this.offset = 0;
        this.port.postMessage({ type: 'audioData', data: packet.buffer }, [packet.buffer]);
      }
    }
    return true;
  }
}

registerProcessor('audioProcessorWorklet', BolBahiAudioProcessor);
