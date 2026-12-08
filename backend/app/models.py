from typing import Annotated, Literal
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, field_validator, model_validator

Positive = Annotated[FiniteFloat, Field(gt=0)]
VectorRow = Annotated[list[FiniteFloat], Field(min_length=6, max_length=6)]


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid")


class DetailTrack(Model):
    startJd: FiniteFloat
    stepDays: Positive
    samples: list[VectorRow]


class Body(Model):
    id: str
    name: str
    designation: str
    kind: Literal["Planet", "Star", "Moon", "Asteroid", "Dwarf planet"]
    classification: str
    radiusKm: Positive | None
    massKg: Positive | None
    gm: Positive | None
    composition: str | None
    periodDays: Positive | None
    tilt: FiniteFloat | None
    ephemeris: str
    samples: list[VectorRow]
    detailTrack: DetailTrack | None = None


class Encounter(Model):
    id: str
    designation: str
    name: str
    target: Literal["earth", "moon"]
    jd: FiniteFloat
    distanceKm: Annotated[FiniteFloat, Field(ge=0)]
    minKm: FiniteFloat | None
    maxKm: FiniteFloat | None
    speed: FiniteFloat | None
    timeUncertainty: str | None
    orbitId: str | None
    diameterKm: FiniteFloat | None


class Risk(Model):
    designation: str
    probability: Annotated[FiniteFloat, Field(ge=0, le=1)]
    years: str
    solutions: int
    torino: FiniteFloat | None
    lastObservation: str | None


class ObserverSite(Model):
    latitude: FiniteFloat
    longitude: FiniteFloat
    bodies: dict[str, list[Annotated[list[FiniteFloat | None], Field(min_length=4, max_length=4)]]]


class ObserverWindow(Model):
    startJd: FiniteFloat
    endJd: FiniteFloat
    stepDays: Positive
    source: str
    sites: dict[str, ObserverSite]


class Snapshot(Model):
    schema_version: Literal[1] = Field(alias="schema")
    label: str
    startJd: FiniteFloat
    endJd: FiniteFloat
    epochJd: FiniteFloat
    stepDays: Positive
    assembledAt: str
    fetchedAt: str | None
    frame: Literal["SSB_ECLIPJ2000"]
    status: Literal["archive", "cached"]
    bodies: list[Body]
    encounters: list[Encounter]
    risks: list[Risk]
    riskStatus: str
    provenance: dict[str, str]
    observer: ObserverWindow | None = None

    @field_validator("fetchedAt")
    @classmethod
    def dated_cache(cls, value):
        if value is not None and datetime.fromisoformat(value).utcoffset() is None:
            raise ValueError("Cache retrieval time requires a timezone")
        return value

    @model_validator(mode="after")
    def shared_grid(self):
        count = (self.endJd - self.startJd) / self.stepDays
        ids = {b.id for b in self.bodies}
        if not (
            self.startJd <= self.epochJd <= self.endJd
            and 1 <= count <= 10000
            and abs(count - round(count)) < 1e-7
            and {"earth", "sun", "moon"} <= ids
            and len(ids) == len(self.bodies)
            and all(len(b.samples) == round(count) + 1 for b in self.bodies)
        ):
            raise ValueError("Invalid ephemeris coverage or incomplete catalogue")
        return self
