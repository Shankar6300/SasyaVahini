import unittest
from unittest.mock import patch

from fastapi import HTTPException

import main


class QuickQuoteFallbackTests(unittest.TestCase):
    @patch("main.fetch_osrm_quick_quote")
    @patch("main.geocode_india_location")
    def test_pincode_and_district_resolve_to_road_quote(self, geocode, fetch_quote):
        geocode.side_effect = [(18.52, 73.85), (19.07, 72.88)]
        fetch_quote.return_value = {
            "distanceKm": 72.4,
            "durationMinutes": 93,
            "source": "OSRM",
        }
        request = main.QuickQuoteRequest(
            originPincode="410501",
            destDistrict="Mumbai",
        )

        result = main.quick_quote_post(request)

        self.assertEqual(result["data"]["source"], "OSRM")
        self.assertEqual(result["data"]["resolvedOrigin"]["source"], "GEOCODED_PINCODE")
        self.assertEqual(result["data"]["resolvedDestination"]["source"], "GEOCODED_DISTRICT")
        fetch_quote.assert_called_once_with(18.52, 73.85, 19.07, 72.88)

    def test_missing_coordinates_and_location_returns_structured_error(self):
        with self.assertRaises(HTTPException) as raised:
            main.quick_quote_post(main.QuickQuoteRequest())

        self.assertEqual(raised.exception.status_code, 422)
        self.assertEqual(raised.exception.detail["code"], "LOCATION_REQUIRED")

    @patch("main.geocode_india_location", return_value=None)
    def test_unmatched_location_returns_structured_error(self, _geocode):
        with self.assertRaises(HTTPException) as raised:
            main.resolve_quote_coordinates(None, None, "999999", None, "origin")

        self.assertEqual(raised.exception.status_code, 422)
        self.assertEqual(raised.exception.detail["code"], "LOCATION_NOT_FOUND")


if __name__ == "__main__":
    unittest.main()
