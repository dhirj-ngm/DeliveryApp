"use client"

import { useActionState, useState } from "react"
import { saveDeliveryPin } from "@lib/data/cart"

export default function DeliveryPin({ pin }: { pin?: [number, number] }) {
  const [state, action, saving] = useActionState(saveDeliveryPin, {
    ok: false,
    message: "",
  })
  const [latitude, setLatitude] = useState(pin?.[1]?.toString() ?? "")
  const [longitude, setLongitude] = useState(pin?.[0]?.toString() ?? "")
  const [locationError, setLocationError] = useState("")

  function useCurrentLocation() {
    setLocationError("")
    if (!navigator.geolocation) {
      setLocationError("Location is unavailable. Enter the coordinates below.")
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLatitude(coords.latitude.toFixed(6))
        setLongitude(coords.longitude.toFixed(6))
      },
      () =>
        setLocationError(
          "Location is unavailable. Enter the coordinates below.",
        ),
    )
  }

  return (
    <form
      action={action}
      className="flex flex-col gap-3 rounded-md border border-ui-border-base p-4"
    >
      <h2 className="text-lg font-semibold">Delivery pin</h2>
      <p>Use the location of the delivery entrance.</p>
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          className="underline"
          onClick={useCurrentLocation}
        >
          Use current location
        </button>
        <a
          className="underline"
          href="https://www.openstreetmap.org/#map=15/26.791/81.000"
          target="_blank"
          rel="noreferrer"
        >
          Find coordinates on OpenStreetMap
        </a>
      </div>
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-1 flex-col gap-1">
          Latitude
          <input
            required
            type="number"
            step="any"
            min={-90}
            max={90}
            name="latitude"
            value={latitude}
            onChange={(event) => setLatitude(event.target.value)}
            className="rounded-md border border-ui-border-base px-3 py-2"
          />
        </label>
        <label className="flex flex-1 flex-col gap-1">
          Longitude
          <input
            required
            type="number"
            step="any"
            min={-180}
            max={180}
            name="longitude"
            value={longitude}
            onChange={(event) => setLongitude(event.target.value)}
            className="rounded-md border border-ui-border-base px-3 py-2"
          />
        </label>
      </div>
      <button
        type="submit"
        disabled={saving}
        className="self-start rounded-md border border-ui-border-base px-4 py-2"
      >
        {saving ? "Saving…" : "Save delivery pin"}
      </button>
      {locationError && <p role="alert">{locationError}</p>}
      {state.message && (
        <p role={state.ok ? "status" : "alert"}>{state.message}</p>
      )}
    </form>
  )
}
