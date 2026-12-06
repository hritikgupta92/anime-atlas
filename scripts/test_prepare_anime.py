import unittest
from prepare_anime import normalize, number

class PreparationTests(unittest.TestCase):
    def test_numbers(self):
        self.assertIsNone(number("NaN"))
        self.assertIsNone(number(""))
        self.assertEqual(number("220.0", True), 220)

    def test_row_and_stable_id(self):
        row = {"mal_id": "20", "title": "Naruto", "type": "TV", "synopsis": "A ninja adventure. " * 10,
               "year": "2002.0", "episodes": "220.0", "genres": "Action, Adventure"}
        record = normalize(row)
        self.assertEqual(record["id"], 20)
        self.assertEqual(record["payload"]["franchise"], "Naruto")
        self.assertEqual(record["payload"]["genres"], ["Action", "Adventure"])
        self.assertEqual(normalize(row), record)
        self.assertIsNone(normalize({**row, "synopsis": ""}))
        self.assertIsNone(normalize({**row, "mal_id": "1.5"}))

if __name__ == "__main__":
    unittest.main()
