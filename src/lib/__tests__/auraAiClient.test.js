import { test, describe, vi, afterEach } from 'vitest';
import assert from 'node:assert';

vi.mock('../authClient.js', () => ({
    authClient: {
        getToken: vi.fn().mockResolvedValue('test-token')
    }
}));

vi.mock('../auraChatStore.js', () => ({
    auraChatStore: {
        getGuestSessionId: vi.fn().mockReturnValue('test-session'),
        getVerifiedBirthDetails: vi.fn().mockReturnValue(null)
    }
}));

// Mock the Vite environment variables
vi.stubEnv('VITE_API_BASE_URL', '/api');

import { auraAiClient } from '../auraAiClient.js';

describe('auraAiClient', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    test('sendMessageStream fetch rejection calls onError and returns fallback', async () => {
        const mockFetch = vi.fn(() => Promise.reject(new Error("Network Error")));
        vi.stubGlobal('fetch', mockFetch);

        let onErrorCalled = false;
        let receivedError = null;

        const result = await auraAiClient.sendMessageStream({
            message: "Hello",
            conversationId: "test-conv",
            onError: (err) => {
                onErrorCalled = true;
                receivedError = err;
            }
        });

        assert.strictEqual(mockFetch.mock.calls.length, 2);
        assert.strictEqual(onErrorCalled, true);
        assert.strictEqual(receivedError.message, "Network Error");
        assert.strictEqual(result.requiresHuman, true);
        assert.ok(result.text.includes("Namaste"));
    });

    test('abortActiveStream cleanly aborts active stream without calling onError or showing maintenance message', async () => {
        const mockFetch = vi.fn((url, options) => {
            return new Promise((resolve, reject) => {
                options.signal.addEventListener('abort', () => {
                    const abortErr = new Error('The operation was aborted');
                    abortErr.name = 'AbortError';
                    reject(abortErr);
                });
            });
        });
        vi.stubGlobal('fetch', mockFetch);

        let onErrorCalled = false;
        let onDoneCalled = false;

        const streamPromise = auraAiClient.sendMessageStream({
            message: "Hello while streaming",
            conversationId: "test-conv-2",
            onError: () => {
                onErrorCalled = true;
            },
            onDone: () => {
                onDoneCalled = true;
            }
        });

        // Abort while stream is pending
        auraAiClient.abortActiveStream();
        const result = await streamPromise;

        assert.strictEqual(onErrorCalled, false);
        assert.strictEqual(onDoneCalled, false);
        assert.strictEqual(result.aborted, true);
    });

    test('sendMessageStream recovers cleanly via JSON sendMessage when SSE endpoint fails', async () => {
        const mockFetch = vi.fn((url) => {
            if (String(url).includes('stream=true')) {
                return Promise.resolve({
                    ok: false,
                    status: 502,
                    json: async () => ({ message: 'SSE timeout' })
                });
            }
            return Promise.resolve({
                ok: true,
                status: 200,
                headers: { get: () => 'application/json' },
                json: async () => ({
                    success: true,
                    data: {
                        text: '🙏 हर हर महादेव! यह JSON बैकअप से प्राप्त पूर्ण उत्तर है।',
                        products: [],
                        coupons: []
                    }
                })
            });
        });
        vi.stubGlobal('fetch', mockFetch);

        let doneData = null;
        let errorCalled = false;

        const result = await auraAiClient.sendMessageStream({
            message: '5 mukhi benefits',
            mode: 'panditji',
            panditPreferences: { responseStyle: 'balanced', chartStyle: 'chart' },
            conversationId: 'conv-recover-1',
            onDone: (d) => { doneData = d; },
            onError: () => { errorCalled = true; }
        });

        assert.strictEqual(errorCalled, false);
        assert.ok(doneData);
        assert.ok(doneData.text.includes('पूर्ण उत्तर है'));
        assert.ok(result.text.includes('पूर्ण उत्तर है'));
    });

    test('stopping an empty stream’s JSON recovery aborts it without late callbacks', async () => {
        let recoveryStarted;
        const started = new Promise(resolve => { recoveryStarted = resolve; });
        const onDone = vi.fn();
        const onError = vi.fn();
        const fetch = vi.fn((url, { signal }) => {
            if (String(url).includes('stream=true')) {
                return Promise.resolve(new Response('data: [DONE]\n\n', {
                    headers: { 'Content-Type': 'text/event-stream' }
                }));
            }
            recoveryStarted(signal);
            return new Promise((_, reject) => {
                signal.addEventListener('abort', () => reject(signal.reason), { once: true });
            });
        });
        vi.stubGlobal('fetch', fetch);

        const result = auraAiClient.sendMessageStream({
            message: 'कुंडली के बारे में बताइए',
            clearBirthDetails: true,
            onDone,
            onError
        });
        const recoverySignal = await started;
        auraAiClient.abortActiveStream();

        assert.equal((await result).aborted, true);
        assert.equal(recoverySignal.aborted, true);
        assert.equal(onDone.mock.calls.length, 0);
        assert.equal(onError.mock.calls.length, 0);
        const recoveryBody = JSON.parse(fetch.mock.calls[1][1].body);
        assert.equal(recoveryBody.mode, 'panditji');
        assert.equal(recoveryBody.clearBirthDetails, true);
    });

    test('batches a burst of streaming updates while keeping the complete answer', async () => {
        const chunks = Array.from({ length: 60 }, (_, index) => `Word ${index + 1} `);
        const events = chunks.map(delta => `data: ${JSON.stringify({ type: 'chunk', delta })}\n\n`).join('');
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(events, {
            headers: { 'Content-Type': 'text/event-stream' }
        })));
        const onChunk = vi.fn();
        const onDone = vi.fn();

        await auraAiClient.sendMessageStream({ message: 'Explain the result', onChunk, onDone });

        assert.equal(onChunk.mock.calls.length, 1);
        assert.equal(onDone.mock.calls[0][0].text, chunks.join('').trim());
    });

    test('updateSettings returns success: false on non-OK HTTP responses instead of reporting success', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
            ok: false,
            status: 403,
            json: async () => ({ message: 'Admin authorization required' })
        });
        vi.stubGlobal('fetch', mockFetch);

        const res = await auraAiClient.updateSettings({ activeAiModel: 'nvidia/nemotron-3-super-120b-a12b' });
        assert.strictEqual(res.success, false);
        assert.strictEqual(res.status, 403);
        assert.ok(res.message.includes('Admin authorization required'));
    });
});
