'use strict';

const fs = require('node:fs');
const promises = require('node:fs/promises');
const output = process.env.IP20_TELEMETRY;
const counters = {};
const peaks = {};
const begin = performance.now();

if (output) {
  for (const name of ['lstat', 'stat', 'realpath', 'readdir', 'opendir', 'open', 'readFile', 'mkdir', 'rename', 'unlink']) {
    const original = promises[name];
    promises[name] = function (...args) {
      counters[name] = (counters[name] ?? 0) + 1;
      const request = original.apply(this, args);
      if (name === 'readdir') return request.then(entries => {
        counters.readdirEntries = (counters.readdirEntries ?? 0) + entries.length;
        return entries;
      });
      if (name === 'open') return request.then(handle => {
        const read = handle.read;
        handle.read = function (...readArgs) {
          counters.handleReads = (counters.handleReads ?? 0) + 1;
          return read.apply(this, readArgs).then(result => {
            counters.handleReadBytes = (counters.handleReadBytes ?? 0) + result.bytesRead;
            return result;
          });
        };
        return handle;
      });
      return request;
    };
  }
  function flush() {
    for (const [key, value] of Object.entries(process.memoryUsage())) {
      peaks[key] = Math.max(peaks[key] ?? 0, value);
    }
    fs.writeFileSync(output, JSON.stringify({
      elapsed_ms: performance.now() - begin,
      process_peak_rss_bytes: process.resourceUsage().maxRSS * 1024,
      sampled_process_memory_bytes: peaks,
      application_fs_calls: counters
    }));
  }
  setInterval(flush, 500).unref();
  process.on('exit', flush);
}
