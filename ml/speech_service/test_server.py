"""Tries the door without the model, so it runs anywhere with Python alone: python -m unittest test_server.py"""
import base64
import json
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

import server


def fake(sound, mime_type, text):
    words = server.words_of(text)
    if not words or sound == b'silence':
        raise server.CannotScore('nothing to score')
    if sound == b'broken':
        raise RuntimeError('a fault that names the child Asha')
    return [{'word': w, 'sounds': [{'sound': 'K', 'start': 0.1, 'end': 0.2, 'chance_wrong': 1.5, 'flag': True, 'flag_child': True}]} for w in words], 0.0024


class Door(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(('127.0.0.1', 0), server.make_handler(fake, 'secret', 'abc123'))
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.at = f'http://127.0.0.1:{cls.server.server_address[1]}'

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()

    def ask(self, body, key='secret', path='/score'):
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        request = urllib.request.Request(self.at + path, data, {'Content-Type': 'application/json', **({'Authorization': f'Bearer {key}'} if key else {})})
        try:
            with urllib.request.urlopen(request) as res:
                return res.status, json.load(res)
        except urllib.error.HTTPError as err:
            return err.code, json.load(err)

    def body(self, sound=b'sound', text="We call it Bear's den!"):
        return {'audio': base64.b64encode(sound).decode(), 'mimeType': 'audio/webm', 'text': text}

    def test_a_recording_gets_one_chance_for_each_sound(self):
        status, reply = self.ask(self.body())
        self.assertEqual(status, 200)
        self.assertEqual([reply['model'], reply['modelId'], reply['cut']], [server.MODEL, 'abc123', 0.0024])
        self.assertEqual([w['word'] for w in reply['words']], ['We', 'call', 'it', "Bear's", 'den'])
        self.assertEqual(reply['words'][0]['sounds'], [{'sound': 'K', 'start': 0.1, 'end': 0.2, 'chance': 1.0}])

    def test_only_the_platform_may_ask(self):
        self.assertEqual(self.ask(self.body(), key='')[0], 401)
        self.assertEqual(self.ask(self.body(), key='wrong')[0], 401)

    def test_what_cannot_be_scored_is_said_so(self):
        self.assertEqual(self.ask(self.body(b'silence')), (422, {'error': 'nothing to score'}))
        self.assertEqual(self.ask(self.body(text='123 !!'))[0], 422)

    def test_a_fault_never_repeats_what_it_was_about(self):
        self.assertEqual(self.ask(self.body(b'broken')), (500, {'error': 'the model failed'}))

    def test_other_requests_are_refused(self):
        self.assertEqual(self.ask(b'not json')[0], 400)
        self.assertEqual(self.ask({'audio': '***', 'mimeType': 'audio/webm', 'text': 'cat'})[0], 400)
        self.assertEqual(self.ask({'audio': 5, 'mimeType': 'audio/webm', 'text': 'cat'})[0], 400)
        self.assertEqual(self.ask(self.body(), path='/other')[0], 404)
        with urllib.request.urlopen(self.at + '/health') as res:
            self.assertEqual(json.load(res), {'ready': True})

    def test_words(self):
        self.assertEqual(server.words_of("It's 3 o'clock — go, Tom!"), ["It's", "o'clock", 'go', 'Tom'])
        self.assertEqual(len(server.words_of('a ' * 200)), server.MOST_WORDS)

    def test_only_known_kinds_of_recording_are_read(self):
        for kind in ('text/html', 'audio/wav; codecs=opus', ''):
            with self.assertRaises(server.CannotScore):
                server.decode(b'x', kind)

    def test_a_recording_must_be_long_enough_for_its_sounds(self):
        self.assertFalse(server.long_enough(0.5, 4))
        self.assertTrue(server.long_enough(0.6, 4))


if __name__ == '__main__':
    unittest.main()
