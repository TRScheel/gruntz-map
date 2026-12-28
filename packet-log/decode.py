#!/usr/bin/env python3
"""Read a classic pcap stream and report timestamped Gruntz application messages.

This is deliberately passive: it reads captured packets and never injects traffic.
"""

from __future__ import annotations

import argparse
import base64
import ctypes
import ctypes.util
import datetime as dt
import ipaddress
import json
import os
import pathlib
import re
import struct
import sys
import xml.etree.ElementTree as ET
from collections import defaultdict

try:
    from lz4.block import decompress as _lz4_block_decompress
except ImportError:
    _lz4_block_decompress = None


MESSAGE_NAMES = {
    134: "JoinRequest", 135: "JoinResponse", 136: "JoinReject",
    137: "ChunkDeltas", 138: "ChunkKeyframe", 139: "ChunkNack",
    140: "ChunkSubscriptions", 141: "MoveIntent", 142: "ChatSend",
    143: "ChatReceive", 144: "TurfSet", 145: "VerbRequest",
    146: "ReservedTimeOfDay", 147: "SlotCommand", 148: "Interact",
    149: "DebugSpawn", 150: "TypingState", 151: "FireInput",
    152: "ChunkKeyframeLz4", 153: "FaceInput", 154: "ThrowInput",
    155: "GhostRelease", 156: "GhostReturn", 157: "GhostLayer",
    158: "PossessionChange", 159: "ApcCommand", 160: "SmesCommand",
    161: "Fragment", 162: "ChemCommand", 163: "SelectLoadout",
    164: "SpawnGrant", 165: "SelectReject", 166: "CookCommand",
    167: "EquipRequest", 168: "EquipResponse", 169: "Point",
    170: "Announce", 171: "RespawnRequest", 172: "LaserAim",
    173: "PlayerAccount", 174: "AtmPurchase", 175: "CrtKeypress",
    176: "SlotMachineCommand", 177: "RegisterCommand", 178: "MapAssigned",
    179: "LobbySelect", 180: "SelectAck", 181: "Extracted",
    182: "RoundEndReport", 183: "ClientReady", 184: "GhostFollow",
    185: "GhostFollowState", 186: "AtmWithdraw", 187: "ErtOffer",
    188: "ErtResponse", 189: "BeaconState", 190: "ErtBriefing",
    191: "ErtDeployRequest", 192: "LabelCommand", 194: "VoteCast",
    195: "VoteResult", 196: "RenameCommand", 197: "AuthChallenge",
    198: "AuthTicket", 199: "LaptopRosterRequest", 200: "LaptopRoster",
    201: "LaptopCommand", 202: "RoundEndManifest", 203: "RoundEndLastWords",
    204: "Emote", 205: "ZoneWarning", 206: "CrewCensus", 207: "CrewTrack",
    208: "CrewSelect", 209: "VehiclePoses", 210: "VehicleCommand",
    211: "SatisfactionResult", 212: "ChunkDeltasReplay", 213: "GhostEvent",
    214: "PlayerProgress", 215: "SpawnOptions", 216: "SupplyOrder",
    217: "FieldSupplyAccount", 218: "LoadoutTime", 219: "TitleCard",
    220: "RoleBans", 221: "RoundEndPromotions", 222: "ChunkRepair",
    223: "ChunkRepairLz4", 224: "GuardExecution", 225: "RoleVoteCast",
    226: "CommandAnnounceSend", 227: "CommandAnnouncement",
    228: "CommandAnnounceReady", 229: "RoleDrawWindow", 230: "FlagNameDenyList",
    231: "CommandSettingSet", 232: "BodyVerdict", 233: "ShowcaseRequest",
    234: "Showcase", 235: "ShowcaseUnseen", 236: "RoundEndAwards",
    237: "ConsoleDropRequest", 238: "ServerShutdown", 239: "DivisionAnnouncement",
    240: "Commend", 241: "CommendState", 242: "MvpBallot",
    243: "RoundEndLooks",
}

# RakNet control messages can be carried inside reliable datagram frames. They
# are below the game's application message range, so retain names for the two
# transport events that tell us the client has left the server.
RAKNET_CONTROL_NAMES = {
    0x1B: "RakNetDisconnectionNotification",
    0x1C: "RakNetConnectionLost",
}

CHUNK_EVENT_NAMES = {
    1: "Move", 2: "Spawn", 3: "Despawn", 4: "Enter", 5: "Leave",
    6: "Containment", 7: "ActiveHand", 8: "DefChange", 9: "Say",
    10: "Typing", 11: "Appearance", 12: "Wield", 13: "DoAfterStart",
    14: "DoAfterEnd", 15: "Flavor", 16: "Gunshot", 17: "BulletImpact",
    18: "GunAudio", 19: "GunDelta", 20: "ReagentDelta", 21: "HealthDelta",
    22: "BloodDelta", 23: "StackDelta", 24: "Throw", 25: "MagazineDelta",
    26: "BuckleDelta", 27: "SurgeryDelta", 28: "NameDelta", 29: "PullDelta",
    30: "TransfusionDelta", 31: "NeedsDelta", 32: "FireDelta",
    33: "FireStacksDelta", 35: "AiAggro", 36: "FlameJet",
    37: "AmmoBoxDelta", 38: "Anchor", 39: "SmesDelta", 40: "ChemChargeDelta",
    41: "VendorDelta", 42: "CookDelta", 43: "Point", 44: "WetDelta",
    45: "BioprinterDelta", 46: "SleeperDelta", 47: "Bloodied", 48: "TurfDelta",
    49: "WallDamageDelta", 50: "BreakDelta", 51: "LaserAim",
    52: "SlotMachineDelta", 53: "Parachuting", 54: "BreakdownSpark",
    55: "ExtinguishJet", 56: "SootDelta", 57: "SentryDelta", 58: "LaptopDelta",
    59: "PortGenDelta", 60: "PortGenTether", 61: "CellDelta",
    62: "ElevatorDelta", 63: "VehicleRefused", 64: "Suppression",
    65: "ChemHeaterDelta", 66: "SmokeDelta", 67: "CompactHealthDelta",
    68: "PortGenRoutes", 69: "SupplyStockDelta", 70: "DressDelta",
    71: "CookStationDelta", 72: "SnowCleared", 73: "BurstSuppression",
}

WORLD_EVENT_NAMES = {
    1: "Time", 2: "RosterUpsert", 3: "RosterRemove", 4: "RadioText",
    5: "DebugFlags", 6: "RoomPower", 7: "Rain", 8: "Wind",
    9: "Lightning", 10: "Detonation", 11: "RoundPhase", 12: "GunshotCue",
    13: "Fog", 14: "AnomalyFlags", 15: "LightningStrike", 16: "SpaceRoster",
    17: "VehiclePhase", 18: "VehicleEngine", 19: "TentRoom",
    20: "RoundPopulation", 21: "DropZoneMark", 22: "CommandSettings",
    23: "ConsoleDrop", 24: "Snow", 25: "Cold", 26: "SnowCover",
    27: "IndirectRound",
}


def u24le(data: bytes, offset: int) -> int:
    if offset + 3 > len(data):
        raise ValueError("short uint24")
    return data[offset] | (data[offset + 1] << 8) | (data[offset + 2] << 16)


_LZ4 = None


def decompress_keyframe(payload: bytes) -> bytes:
    global _LZ4
    if len(payload) < 4:
        raise ValueError("short compressed keyframe")
    expected = int.from_bytes(payload[:4], "little")
    if expected > 1_048_576:
        raise ValueError(f"keyframe uncompressed length {expected} exceeds cap")
    if _lz4_block_decompress is not None:
        try:
            result = _lz4_block_decompress(payload[4:], uncompressed_size=expected)
            if len(result) == expected:
                return result
        except Exception:
            pass
    if _LZ4 is None:
        library = ctypes.util.find_library("lz4")
        if not library:
            raise ValueError("liblz4 is required to decode compressed keyframes")
        _LZ4 = ctypes.CDLL(library)
        _LZ4.LZ4_decompress_safe.argtypes = (ctypes.c_void_p, ctypes.c_void_p, ctypes.c_int, ctypes.c_int)
        _LZ4.LZ4_decompress_safe.restype = ctypes.c_int
    source = ctypes.create_string_buffer(payload[4:])
    target = ctypes.create_string_buffer(expected)
    length = _LZ4.LZ4_decompress_safe(source, target, len(payload) - 4, expected)
    if length != expected:
        raise ValueError(f"LZ4 decode returned {length}, expected {expected}")
    return target.raw[:length]


def parse_vehicle_poses(payload: bytes):
    cursor = Cursor(payload)
    count = cursor.u8()
    if count > 8 or cursor.offset + count * 51 != len(payload):
        raise ValueError(f"vehicle pose count {count} does not match {len(payload) - cursor.offset} remaining bytes")
    poses = []
    for _ in range(count):
        slot = cursor.u8(); generation = cursor.u16(); tick = cursor.u32()
        pos_x = struct.unpack("<i", cursor.take(4))[0]; pos_y = struct.unpack("<i", cursor.take(4))[0]
        vel_x = struct.unpack("<h", cursor.take(2))[0]; vel_y = struct.unpack("<h", cursor.take(2))[0]
        altitude = cursor.u16(); heading = cursor.u8(); turn = cursor.u8(); phase = cursor.u8(); phase_end = tick + cursor.u16()
        layer = cursor.u8(); throttle = cursor.u8(); fuel = cursor.u8(); flags = cursor.u8(); battery = cursor.u8()
        fuel_pressure = cursor.u8(); n1 = cursor.u8(); rotor_rpm = cursor.u8(); egt_quad = cursor.u8(); engine_seconds = cursor.u8()
        capable_px = cursor.u8(); vertical_speed = struct.unpack("<b", cursor.take(1))[0]; engine_state = cursor.u8()
        hold_altitude = cursor.u8(); weapons = cursor.u8(); turret_train = cursor.u8(); seats = cursor.u8()
        drive = cursor.u8(); thrust = struct.unpack("<b", cursor.take(1))[0]; thrust_serial = cursor.u16()
        drive_speed = struct.unpack("<h", cursor.take(2))[0]; turn_remainder = struct.unpack("<b", cursor.take(1))[0]; hatch_open = bool(cursor.u8())
        poses.append({"slot": slot, "generation": generation, "tick": tick, "position_x_raw": pos_x, "position_y_raw": pos_y,
            "velocity_x_raw": vel_x, "velocity_y_raw": vel_y, "altitude_px": altitude, "heading": heading,
            "hover_settle": bool(turn & 4), "heading_step": turn >> 3, "phase": phase, "phase_end_tick": phase_end,
            "layer": layer, "throttle_percent": throttle, "fuel_percent": fuel, "flags": flags, "battery_percent": battery,
            "fuel_pressure_percent": fuel_pressure, "n1_percent": n1, "rotor_rpm_percent": rotor_rpm, "egt_quarters": egt_quad,
            "engine_seconds": engine_seconds, "capable_px": capable_px, "vertical_speed": vertical_speed, "engine_state": engine_state,
            "hold_altitude_px": hold_altitude, "weapons": weapons, "turret_train": turret_train, "seats": seats,
            "range_gear_flags": drive, "range": drive & 7, "gear": (drive >> 3) & 7, "drivable": bool(drive & 64),
            "parking": bool(drive & 128), "thrust_packed": thrust, "thrust_serial": thrust_serial,
            "drive_speed_sub": drive_speed, "turn_remainder": turn_remainder, "hatch_open": hatch_open})
    return {"vehicle_pose_count": count, "vehicle_poses": poses}


def unpack_marker_tile(packed: int):
    return {"x": packed & 0xFFF, "y": (packed >> 12) & 0xFFF, "layer": (packed >> 24) & 0xFF}


def parse_crew_track(payload: bytes):
    cursor = Cursor(payload)
    monitor = cursor.entity(); player = cursor.u16(); packed_tile = cursor.u32(); flags = cursor.u8()
    if cursor.offset != len(payload):
        raise ValueError(f"crew track has {len(payload) - cursor.offset} trailing bytes")
    return {"monitor": monitor, "player": player, "packed_tile": packed_tile, "tile": unpack_marker_tile(packed_tile),
        "flags": flags, "active": bool(flags & 1), "lost": bool(flags & 2), "synced": bool(flags & 4)}


def parse_crew_census(payload: bytes):
    cursor = Cursor(payload)
    monitor = cursor.entity(); block = cursor.take(259)
    if cursor.offset != len(payload):
        raise ValueError(f"crew census has {len(payload) - cursor.offset} trailing bytes")
    players = []
    for player in range(256):
        state = (block[player >> 2] >> ((player & 3) * 2)) & 3
        offline = bool(block[129 + (player >> 3)] & (1 << (player & 7)))
        perma = bool(block[194 + (player >> 3)] & (1 << (player & 7)))
        if state or offline or perma:
            players.append({"player": player, "state": state, "offline": offline, "perma": perma})
    return {"monitor": monitor, "tracked_player_count": len(players), "players": players}


def parse_body_verdict(payload: bytes):
    if len(payload) != 1:
        raise ValueError(f"body verdict has {len(payload)} bytes, expected 1")
    value = payload[0]
    names = {0: "None", 1: "Revivable", 2: "Final"}
    if value not in names:
        raise ValueError(f"unknown body verdict {value}")
    return {"verdict_id": value, "verdict": names[value]}


def parse_chunk_subscriptions(payload: bytes):
    cursor = Cursor(payload)
    server_tick = cursor.u32()

    def read_chunk_ref():
        return {"layer": cursor.u8(), "cx": cursor.u16(), "cy": cursor.u16()}

    def read_add():
        chunk = read_chunk_ref()
        flags = cursor.u8()
        return {**chunk, "empty_live": bool(flags & 1), "seq": cursor.u16()}

    roster_add_count = cursor.u16()
    if roster_add_count > 4096:
        raise ValueError(f"subscription roster add count {roster_add_count} exceeds 4096")
    roster_adds = [read_add() for _ in range(roster_add_count)]
    roster_remove_count = cursor.u16()
    if roster_remove_count > 4096:
        raise ValueError(f"subscription roster remove count {roster_remove_count} exceeds 4096")
    roster_removes = [read_chunk_ref() for _ in range(roster_remove_count)]
    space_roster = []
    if cursor.offset < len(payload):
        space_count = cursor.u8()
        if space_count > 8:
            raise ValueError(f"space roster count {space_count} exceeds 8")
        for _ in range(space_count):
            slot = cursor.u8(); generation = cursor.u16(); width = cursor.u16(); height = cursor.u16()
            anchor_x = cursor.u16(); anchor_y = cursor.u16(); anchor_layer = cursor.u8()
            fill_turf = cursor.u16(); vehicle_def = cursor.u16(); hull = cursor.entity()
            space_roster.append({"slot": slot, "generation": generation, "width": width, "height": height,
                "anchor_x": anchor_x, "anchor_y": anchor_y, "anchor_layer": anchor_layer,
                "fill_turf": fill_turf, "vehicle_definition": vehicle_def, "hull": hull})
    # Observed subscription payloads may end at the authoritative roster tail;
    # other layouts append a separate incremental add list.
    add_count = cursor.u16() if cursor.offset < len(payload) else 0
    if add_count > 4096:
        raise ValueError(f"subscription add count {add_count} exceeds 4096")
    adds = [read_add() for _ in range(add_count)]
    if cursor.offset != len(payload):
        raise ValueError(f"chunk subscriptions have {len(payload) - cursor.offset} trailing bytes")
    return {"server_tick": server_tick, "roster_add_count": roster_add_count, "roster_adds": roster_adds,
        "roster_remove_count": roster_remove_count, "roster_removes": roster_removes,
        "space_roster": space_roster, "add_count": add_count, "adds": adds}


def parse_client_input(message_id: int, payload: bytes):
    cursor = Cursor(payload)
    if message_id == 141:
        sequence = cursor.u16(); direction = cursor.u8(); mode = cursor.u8(); intent = cursor.u8()
        result = {"sequence": sequence, "direction": direction,
            "direction_name": {0: "North", 1: "East", 2: "South", 3: "West", 255: "Idle"}.get(direction, f"Unknown({direction})"),
            "mode": mode, "mode_name": {0: "Walk", 1: "Run", 2: "Prone"}.get(mode, f"Unknown({mode})"),
            "intent": intent, "intent_name": {0: "Help", 1: "Disarm", 2: "Grab", 3: "Harm"}.get(intent, f"Unknown({intent})"),
            "climb": cursor.u8(), "hold_breath": bool(cursor.u8()), "face_lock": bool(cursor.u8()),
            "stop_after_serial": cursor.u8(), "owed_direction": cursor.u8()}
    elif message_id == 151:
        held = bool(cursor.u8()); aim_x = cursor.u16(); aim_y = cursor.u16(); aim_cell = cursor.u8(); target_zone = cursor.u8()
        result = {"held": held, "aim_x": aim_x, "aim_y": aim_y, "aim_cell": aim_cell,
            "target_zone": target_zone,
            "target_zone_name": {0: "Chest", 1: "Head", 2: "Groin", 3: "Left arm", 4: "Right arm", 5: "Left leg",
                6: "Right leg", 7: "Left hand", 8: "Right hand", 9: "Left foot", 10: "Right foot", 11: "Eyes"}.get(target_zone, f"Unknown({target_zone})"),
            "aim_layer": cursor.u8(), "target_entity": cursor.entity()}
    elif message_id in (153, 172):
        result = {"aim_x": cursor.u16(), "aim_y": cursor.u16()}
        if message_id == 172:
            result["aim_cell"] = cursor.u8()
        result["aim_layer"] = cursor.u8()
    elif message_id == 154:
        result = {"aim_x": cursor.u16(), "aim_y": cursor.u16(), "aim_cell": cursor.u8(), "target_zone": cursor.u8(),
            "aim_layer": cursor.u8(), "self_launch": bool(cursor.u8())}
    else:
        raise ValueError(f"unsupported client input message {message_id}")
    if cursor.offset != len(payload):
        raise ValueError(f"client input message {message_id} has {len(payload) - cursor.offset} trailing bytes")
    return result


def parse_keyframe(payload: bytes, compressed=False, repair=False, entity_names=None, entity_definitions=None, reagent_names=None):
    body = decompress_keyframe(payload) if compressed else payload
    cursor = Cursor(body)
    tick = cursor.u32(); layer = cursor.u8(); cx = cursor.u16(); cy = cursor.u16(); seq = cursor.u16(); count = cursor.u16()
    result = {"server_tick": tick, "layer": layer, "cx": cx, "cy": cy, "seq": seq, "entity_count": count,
        "compressed": compressed, "repair": repair}
    if repair:
        result["hole_tick"] = cursor.u32()
        removed_count = cursor.u16()
        result["removed_entities"] = [cursor.entity() for _ in range(removed_count)]
    if layer == 255:
        result["world_keyframe"] = True
        result["world_state_bytes_unparsed"] = len(body) - cursor.offset
        return result
    entities = []
    for _ in range(count):
        entity, definition, state = skip_entity_state(cursor, reagent_names)
        row = {"entity": entity, "definition": definition, **state}
        if entity_definitions is not None:
            entity_definitions[entity] = definition
        if entity_names is not None:
            row["entity_name"] = entity_names.get(definition)
        entities.append(row)
    result["entities"] = entities
    tile_sections = {}
    def read_tile_section(name, row_reader):
        section_count = cursor.u16()
        if section_count > 256:
            raise ValueError(f"{name} tile count {section_count} exceeds 256")
        rows = []
        for _ in range(section_count):
            tile_index = cursor.u8()
            rows.append({"tile_index": tile_index, **row_reader()})
        if rows:
            tile_sections[name] = rows
    read_tile_section("blood", lambda: {"fan": cursor.u16(), "spread": cursor.u16(), "drops": cursor.u8(), "smear": cursor.u8(), "prints": cursor.u8(), "extra": cursor.u8()})
    read_tile_section("soot", lambda: {"direction_levels": cursor.u16(), "extra": cursor.u8()})
    read_tile_section("fire", lambda: {"level": cursor.u8()})
    read_tile_section("wet", lambda: {})
    read_tile_section("smoke", lambda: {"level": cursor.u8()})
    read_tile_section("turf", lambda: {"definition": cursor.u16()})
    read_tile_section("wall", lambda: {"damage": cursor.u8()})
    read_tile_section("snow_cleared", lambda: {"stamp": cursor.u32()})
    result["tile_sections"] = tile_sections
    result["trailing_bytes"] = len(body) - cursor.offset
    return result


def app_frames(datagram: bytes, fragments: dict, direction: str):
    """Yield complete user messages from connected RakNet datagrams.

    Fragmented messages are reassembled by split ID before they are yielded.
    """
    if not datagram or not 0x80 <= datagram[0] <= 0x8D:
        return
    offset = 4  # frame-set ID plus 24-bit datagram sequence
    while offset + 3 <= len(datagram):
        flags = datagram[offset]
        offset += 1
        reliability = flags >> 5
        split = bool(flags & 0x10)
        bit_length = int.from_bytes(datagram[offset:offset + 2], "big")
        offset += 2
        header = 0
        if reliability in (2, 3, 4, 6, 7):
            header += 3  # reliable message index
        if reliability in (1, 4):
            header += 3  # sequenced message index
        if reliability in (1, 3, 4, 7):
            header += 4  # ordering index and channel
        split_meta = None
        split_key = None
        if split:
            header += 10
        if offset + header > len(datagram):
            return
        if split:
            count = int.from_bytes(datagram[offset:offset + 4], "big")
            split_id = int.from_bytes(datagram[offset + 4:offset + 6], "big")
            part = int.from_bytes(datagram[offset + 6:offset + 10], "big")
            if count <= 0 or count > 4096 or part >= count:
                return
            split_key = (direction, split_id, count)
            split_meta = {"count": count, "id": split_id, "part": part}
        offset += header
        body_length = (bit_length + 7) // 8
        if body_length <= 0 or offset + body_length > len(datagram):
            return
        body = datagram[offset:offset + body_length]
        offset += body_length
        if not split and body:
            yield body
        elif split:
            parts = fragments.setdefault(split_key, {})
            parts[part] = body
            if len(parts) == count:
                message = b"".join(parts[index] for index in range(count))
                fragments.pop(split_key, None)
                yield message


def reassemble_game_fragment(message: bytes, sets: dict, direction: str):
    """Reassemble the game's Fragment message layer after RakNet framing."""
    if not message or message[0] != 161:
        return None, message
    payload = message[1:]
    if len(payload) <= 10:
        return {"error": "short fragment header"}, None
    set_id, index, count = struct.unpack_from("<HHH", payload, 0)
    total_bytes = int.from_bytes(payload[6:10], "little")
    fragment = payload[10:]
    detail = {"set_id": set_id, "index": index, "count": count, "total_bytes": total_bytes, "slice_bytes": len(fragment)}
    if count < 2 or index >= count or total_bytes < 2 or total_bytes > 16_000_000 or not fragment:
        sets.pop(direction, None)
        detail["error"] = "invalid fragment dimensions"
        return detail, None
    key = (direction, set_id)
    current = sets.get(key)
    if current and (current["count"] != count or current["total"] != total_bytes):
        sets.pop(key, None)
        current = None
        detail["error"] = "fragment set metadata changed"
        return detail, None
    if current is None:
        current = {"set_id": set_id, "count": count, "total": total_bytes, "parts": {}, "written": 0}
        sets[key] = current
    previous = current["parts"].get(index)
    if previous is not None:
        if previous != fragment:
            sets.pop(key, None)
            detail["error"] = "conflicting duplicate fragment"
            return detail, None
        detail["status"] = "duplicate"
        return detail, None
    if current["written"] + len(fragment) > total_bytes:
        sets.pop(key, None)
        detail["error"] = "fragments exceed declared total"
        return detail, None
    current["parts"][index] = fragment
    current["written"] += len(fragment)
    if len(current["parts"]) < count:
        detail["status"] = "started" if len(current["parts"]) == 1 else "accepted"
        return detail, None
    sets.pop(key, None)
    if current["written"] != total_bytes:
        detail["error"] = "assembled byte count differs from declared total"
        return detail, None
    assembled = b"".join(current["parts"][part_index] for part_index in range(count))
    detail["status"] = "completed"
    detail["reassembled_message_id"] = assembled[0]
    return detail, assembled


def parse_ipv4(packet: bytes, offset: int):
    if offset + 20 > len(packet):
        return None
    ihl = (packet[offset] & 15) * 4
    if ihl < 20 or offset + ihl > len(packet) or packet[offset + 9] != 17:
        return None
    source = str(ipaddress.ip_address(packet[offset + 12:offset + 16]))
    target = str(ipaddress.ip_address(packet[offset + 16:offset + 20]))
    return source, target, offset + ihl


def parse_ipv6(packet: bytes, offset: int):
    if offset + 40 > len(packet):
        return None
    next_header = packet[offset + 6]
    if next_header != 17:
        return None
    source = str(ipaddress.ip_address(packet[offset + 8:offset + 24]))
    target = str(ipaddress.ip_address(packet[offset + 24:offset + 40]))
    return source, target, offset + 40


def udp_payload(packet: bytes, link_type: int):
    if link_type == 1:  # Ethernet
        if len(packet) < 14:
            return None
        offset = 14
        ethertype = int.from_bytes(packet[12:14], "big")
        while ethertype in (0x8100, 0x88A8) and offset + 4 <= len(packet):
            ethertype = int.from_bytes(packet[offset + 2:offset + 4], "big")
            offset += 4
    elif link_type == 113:  # Linux cooked capture v1
        if len(packet) < 16:
            return None
        offset = 16
        ethertype = int.from_bytes(packet[14:16], "big")
    elif link_type == 276:  # Linux cooked capture v2
        if len(packet) < 20:
            return None
        offset = 20
        ethertype = int.from_bytes(packet[0:2], "big")
    elif link_type in (101, 228, 229):  # raw IP
        offset = 0
        ethertype = 0x0800 if packet and packet[0] >> 4 == 4 else 0x86DD
    else:
        return None

    ip = parse_ipv4(packet, offset) if ethertype == 0x0800 else parse_ipv6(packet, offset) if ethertype == 0x86DD else None
    if not ip:
        return None
    source, target, udp_offset = ip
    if udp_offset + 8 > len(packet):
        return None
    source_port, target_port, length = struct.unpack_from("!HHH", packet, udp_offset)
    if length < 8 or udp_offset + length > len(packet):
        return None
    return source, source_port, target, target_port, packet[udp_offset + 8:udp_offset + length]


def parse_pcap(stream):
    header = stream.read(24)
    if len(header) != 24:
        raise ValueError("not a complete classic pcap file")
    magic = header[:4]
    layouts = {
        b"\xd4\xc3\xb2\xa1": ("<", 1_000_000),
        b"\xa1\xb2\xc3\xd4": (">", 1_000_000),
        b"\x4d\x3c\xb2\xa1": ("<", 1_000_000_000),
        b"\xa1\xb2\x3c\x4d": (">", 1_000_000_000),
    }
    if magic not in layouts:
        raise ValueError("expected classic pcap; pcapng is not supported")
    endian, fraction = layouts[magic]
    link_type = struct.unpack_from(endian + "I", header, 20)[0]
    while True:
        record = stream.read(16)
        if not record:
            return
        if len(record) != 16:
            raise ValueError("truncated pcap packet header")
        sec, subsec, captured, _wire = struct.unpack(endian + "IIII", record)
        packet = stream.read(captured)
        if len(packet) != captured:
            raise ValueError("truncated pcap packet")
        yield (sec + subsec / fraction), link_type, packet


def parse_chunk_deltas(body: bytes, reagent_names, entity_names=None, entity_definitions=None, turf_names=None):
    if len(body) < 8:
        return None
    tick = int.from_bytes(body[0:4], "little")
    chunk_count = body[4]
    owed_count = body[7]
    if owed_count > 2:
        return {"server_tick": tick, "chunk_count": chunk_count, "decode_error": "invalid owed-pair count"}
    offset = 8 + owed_count * 7
    chunks = []
    for _ in range(chunk_count):
        if offset + 10 > len(body):
            return {"server_tick": tick, "chunk_count": chunk_count, "decode_error": "short chunk header"}
        kind, layer, cx, cy, seq, length = struct.unpack_from("<BBHHHH", body, offset)
        offset += 10
        if offset + length > len(body):
            return {"server_tick": tick, "chunk_count": chunk_count, "decode_error": "short chunk body"}
        chunk_body = body[offset:offset + length]
        block = {"kind": "cue" if kind == 1 else "delta", "layer": layer, "cx": cx, "cy": cy, "seq": seq, "body_bytes": length}
        if kind == 0:
            if layer == 255:
                events, event_error = parse_world_events(chunk_body)
            else:
                events, event_error = parse_delta_events(chunk_body, reagent_names, layer, cx, cy)
            for event in events:
                event["server_tick"] = tick
                event["server_time_s"] = round(tick / 20, 2)
                if event.get("event") == "TurfDelta" and turf_names is not None:
                    event["turf_definition_name"] = turf_names.get(event.get("turf_definition"))
                entity = event.get("entity")
                if event.get("event") in ("Spawn", "Enter") and entity is not None and event.get("definition") is not None and entity_definitions is not None:
                    entity_definitions[entity] = event["definition"]
                elif event.get("event") == "DefChange" and entity is not None and entity_definitions is not None:
                    entity_definitions[entity] = event["definition"]
                elif event.get("event") in ("Despawn", "Leave") and entity is not None and entity_definitions is not None:
                    entity_definitions.pop(entity, None)
                if entity is not None and entity_definitions is not None and entity in entity_definitions:
                    definition = entity_definitions[entity]
                    event["entity_definition"] = definition
                    if entity_names is not None:
                        event["entity_name"] = entity_names.get(definition)
            block["events"] = events
            if event_error:
                if event_error.endswith("trailing bytes"):
                    block["event_trailing_bytes"] = int(event_error.split()[0])
                elif event_error.endswith("trailing world bytes"):
                    block["event_trailing_bytes"] = int(event_error.split()[0])
                else:
                    block["event_decode_stopped"] = event_error
                    match = re.search(r"offset=(\d+)/(\d+)", event_error)
                    if match:
                        stop_offset = int(match.group(1))
                        block["event_decode_offset"] = stop_offset
                        block["unparsed_event_tail_b64"] = base64.b64encode(chunk_body[max(0, stop_offset - 1):]).decode("ascii")
        chunks.append(block)
        offset += length
    return {"server_tick": tick, "chunk_count": chunk_count, "chunks": chunks}


class Cursor:
    def __init__(self, data: bytes):
        self.data = data
        self.offset = 0

    def take(self, size: int) -> bytes:
        if size < 0 or self.offset + size > len(self.data):
            raise ValueError("event body ended early")
        value = self.data[self.offset:self.offset + size]
        self.offset += size
        return value

    def u8(self) -> int:
        return self.take(1)[0]

    def u16(self) -> int:
        return int.from_bytes(self.take(2), "little")

    def u32(self) -> int:
        return int.from_bytes(self.take(4), "little")

    def u64(self) -> int:
        return int.from_bytes(self.take(8), "little")

    def f32(self) -> float:
        return struct.unpack("<f", self.take(4))[0]

    def entity(self) -> int:
        index = int.from_bytes(self.take(4), "little", signed=True)
        generation = self.u16()
        return index if generation == 0 else (generation << 32) | (index & 0xFFFFFFFF)


def skip_chunk_event(cursor: Cursor, event_type: int, reagent_names):
    """Skip known event layouts and return selected data for the JSON log."""
    name = CHUNK_EVENT_NAMES.get(event_type, f"Unknown({event_type})")
    info = {"type": event_type, "event": name}
    entity = None
    if event_type in (2, 4):
        entity, definition, state = skip_entity_state(cursor, reagent_names)
        info.update(entity=entity, definition=definition, **state)
        return info
    if event_type in (3, 5, 6, 7, 10, 12, 14, 15, 16, 19, 20, 21, 23, 25, 27, 28, 29, 30, 31, 33, 35, 36, 37, 38, 39, 40, 41, 42, 43, 45, 46, 47, 50, 51, 52, 53, 55, 57, 58, 59, 60, 61, 62, 63, 64, 65, 67, 68, 69, 70, 71, 73):
        entity = cursor.entity()
        info["entity"] = entity

    if event_type == 1:  # Move
        entity = cursor.entity()
        packed = cursor.u8()
        info.update(entity=entity, chunk_tile_x=packed & 15, chunk_tile_y=packed >> 4, facing=cursor.u8(), move_ticks=cursor.u8())
    elif event_type in (3, 5):
        pass
    elif event_type == 6:  # Containment
        holder = cursor.entity(); slot = cursor.u8(); x = cursor.u16(); y = cursor.u16(); pixel_x = cursor.take(1)[0]; pixel_y = cursor.take(1)[0]; zone = cursor.u8()
        info.update(holder=holder, slot=slot, x=x, y=y, pixel_x=pixel_x - 256 if pixel_x > 127 else pixel_x, pixel_y=pixel_y - 256 if pixel_y > 127 else pixel_y, embedded_zone=zone)
    elif event_type == 7:
        info["slot"] = cursor.u8()
    elif event_type == 8:
        info["entity"] = cursor.entity(); info["definition"] = cursor.u16(); info["visual_state"] = cursor.u16()
    elif event_type == 9:
        info["entity"] = cursor.entity(); info["player"] = cursor.u16(); length = cursor.u16()
        info["text"] = cursor.take(length).decode("utf-8", errors="replace")
    elif event_type == 10:
        info["slot"] = cursor.u8()
    elif event_type == 11:
        info["entity"] = cursor.entity()
        appearance = Cursor(cursor.take(29))
        appearance.take(9)
        hair = appearance.u32(); gradient = appearance.u32(); facial = appearance.u32(); eyes = appearance.u32()
        limb_mask = appearance.u32()
        limb_names = ("torso", "head", "groin", "left_arm", "right_arm", "left_hand", "right_hand", "left_leg", "right_leg", "left_foot", "right_foot")
        limb_states = ("present", "gone_clean", "gone_stump", "robotic")
        info.update(appearance_colors={"hair": hair, "gradient": gradient, "facial": facial, "eyes": eyes}, limb_mask=limb_mask,
            limbs={name: limb_states[(limb_mask >> (index * 2)) & 3] for index, name in enumerate(limb_names)})
    elif event_type == 12:
        info["slot"] = cursor.u8()
    elif event_type == 13:
        info["visual_state"] = cursor.u16(); info["slot"] = cursor.u8(); info["target_definition"] = cursor.u16(); info["target_delta"] = cursor.u8()
    elif event_type == 14:
        info["cancelled"] = bool(cursor.u8())
    elif event_type == 15:
        info["player"] = cursor.u16(); info["kind"] = cursor.u8(); info["definition"] = cursor.u16(); cursor.take(2); cursor.u8(); info["tile_cell"] = cursor.u8()
    elif event_type == 16:  # Gunshot
        info["gun_definition"] = cursor.u16(); info["ammo_definition"] = cursor.u16(); info["x"] = cursor.u16(); info["y"] = cursor.u16(); cursor.u8(); cursor.u16(); info["rounds"] = cursor.u16(); cursor.u8()
        angles = cursor.u8(); cursor.take(angles * 2); cursor.take(2)
        if cursor.data[cursor.offset - 1] != 255:
            cursor.take(angles * 4)
    elif event_type == 17:
        info["impact_kind"] = cursor.u8(); info["zone"] = cursor.u8(); info["target_definition"] = cursor.u16(); info["ammo_definition"] = cursor.u16(); info["x"] = cursor.u16(); info["y"] = cursor.u16()
    elif event_type == 18:
        info["audio_kind"] = cursor.u8(); info["gun_definition"] = cursor.u16(); info["x"] = cursor.u16(); info["y"] = cursor.u16()
    elif event_type == 19:
        cursor.take(2); cursor.u8(); flags = cursor.u8(); cursor.u8(); cursor.take(2); cursor.u8()
        if flags & 8: cursor.take(24)
    elif event_type == 20:  # ReagentDelta
        count = cursor.u8(); capacity = cursor.u16(); cursor.take(2); temp = cursor.u16(); reagents = []
        if count > 16: raise ValueError("reagent count exceeds 16")
        for _ in range(count):
            definition = cursor.u16()
            reagents.append({"definition": definition, "name": reagent_names.get(definition), "amount_u": cursor.u16() / 100})
        info.update(capacity_u=capacity / 100, temperature_c=round(temp / 10, 1), reagents=reagents)
    elif event_type == 21:  # HealthDelta: mask-driven payload
        mask = cursor.u8()
        info["health_mask"] = mask
        if mask & 1:
            limbs = cursor.u16(); limb_names = ("torso", "head", "groin", "left_arm", "right_arm", "left_hand", "right_hand", "left_leg", "right_leg", "left_foot", "right_foot")
            updates = {}
            for index, name in enumerate(limb_names):
                if limbs & (1 << index):
                    brute = cursor.u16(); burn = cursor.u16(); status = cursor.u8()
                    updates[name] = {"brute": brute / 100, "burn": burn / 100, "status": status,
                        "broken": bool(status & 1), "splinted": bool(status & 2), "bleeding": bool(status & 4),
                        "bandaged": bool(status & 8), "salved": bool(status & 16), "sutured_brute": bool(status & 32),
                        "sutured_burn": bool(status & 64), "internal_bleeding": bool(status & 128)}
            info["limbs"] = updates
        if mask & 2:
            info["systemic"] = {"toxin": cursor.u16() / 100, "oxygen": cursor.u16() / 100, "stun": cursor.u16() / 100, "blood_u": cursor.u16() / 100}
        if mask & 4:
            sleeping = bool(cursor.u8()); resting = bool(cursor.u8()); dnr = bool(cursor.u8()); burst = bool(cursor.u8())
            revive_until = cursor.u32(); state = cursor.u8()
            info["life"] = {"sleeping": sleeping, "resting": resting, "dnr": dnr, "burst": burst,
                "revive_until_tick": revive_until, "state": {0: "Alive", 1: "Unconscious", 2: "Critical", 3: "Dead"}.get(state, f"Unknown({state})")}
        if mask & 8:
            info["organs"] = {name: cursor.u8() for name in ("heart", "lungs", "liver", "kidneys", "brain", "eyes")}
        if mask & 16:
            info["pain_tail"] = {"pain": cursor.u16() / 100, "pain_level": cursor.u8(), "blood_type": cursor.u8(),
                "shock_level": cursor.u8(), "suppression_level": cursor.u8()}
    elif event_type == 67:  # CompactHealthDelta
        limb_mask = cursor.u16(); header = cursor.take(7)
        limb_names = ("torso", "head", "groin", "left_arm", "right_arm", "left_hand", "right_hand", "left_leg", "right_leg", "left_foot", "right_foot")
        updates = {}
        for index, name in enumerate(limb_names):
            if limb_mask & (1 << index):
                packed = cursor.u8()
                updates[name] = {"packed": packed, "brute_stage": packed & 3, "burn_stage": (packed >> 2) & 3,
                    "broken": bool(packed & 16), "splinted": bool(packed & 32), "bleeding": bool(packed & 64)}
        info.update(limb_mask=limb_mask, health_state=header[0], burst=bool(header[1] & 1), resting=bool(header[1] & 2),
            sleeping=bool(header[1] & 4), dnr=bool(header[1] & 8), shock_level=header[2], revive_until_tick=int.from_bytes(header[3:7], "little"),
            limb_updates=updates)
    elif event_type == 22:
        info["x"] = cursor.u16(); info["y"] = cursor.u16()
        info.update(fan=cursor.u16(), spread=cursor.u16(), drops=cursor.u8(), smear=cursor.u8(), prints=cursor.u8(), extra=cursor.u8())
    elif event_type == 23:
        info["count"] = cursor.u16()
    elif event_type == 24:
        info["holder"] = cursor.entity(); info["from_x"] = cursor.u16(); info["from_y"] = cursor.u16(); info["to_x"] = cursor.u16(); info["to_y"] = cursor.u16(); cursor.u8(); info["definition"] = cursor.u16(); cursor.u8()
    elif event_type == 25:
        info["rounds"] = cursor.u16()
    elif event_type == 26:
        info["holder"] = cursor.entity()
    elif event_type == 27:
        count = cursor.u8()
        info["surgery_gates"] = {str(cursor.u8()): cursor.u8() for _ in range(count)}
    elif event_type == 28:
        length = cursor.u16(); info["name"] = cursor.take(length).decode("utf-8", errors="replace")
    elif event_type == 29:
        info["target"] = cursor.entity(); info["hand"] = cursor.u8(); info["carried"] = bool(cursor.u8())
    elif event_type == 30:
        info["patient"] = cursor.entity(); info["draw"] = bool(cursor.u8())
    elif event_type == 31:  # NeedsDelta
        info["hunger_level"] = cursor.u8(); info["hydration_level"] = cursor.u8(); info["flags"] = cursor.u8(); info["alcohol_level"] = cursor.u8()
        temperature = cursor.u8(); skin = cursor.u16(); frost = cursor.u32(); has_core = bool(temperature & 32); has_heat = bool(temperature & 64)
        if has_core: cursor.take(2)
        if has_heat: cursor.take(2)
        info["temperature_flags"] = temperature; info["skin_bands"] = skin; info["frost_stages"] = frost
    elif event_type == 32:
        info["x"] = cursor.u16(); info["y"] = cursor.u16(); info["fire_level"] = cursor.u8()
    elif event_type == 33:
        info["stacks"] = cursor.u8(); info["fire_type"] = cursor.u8()
    elif event_type in (35, 38, 47, 50, 53, 57, 61):
        info["value"] = cursor.u8()
    elif event_type == 36:
        cursor.take(8); info["kind"] = cursor.u8(); info["fire_type"] = cursor.u8()
    elif event_type == 37:
        info["count"] = cursor.u16()
    elif event_type == 39:
        cursor.take(11)
    elif event_type == 40:
        info["charge_centi"] = cursor.u16()
    elif event_type == 41:
        info["tank_deci"] = cursor.u16(); count = cursor.u8(); cursor.take(count)
    elif event_type == 42:
        info["ticks_remaining"] = cursor.u16()
    elif event_type == 43:
        info["player"] = cursor.u16(); info["target"] = cursor.entity(); info["x"] = cursor.u16(); info["y"] = cursor.u16(); info["definition"] = cursor.u16(); info["slot"] = cursor.u8()
    elif event_type == 44:
        info["x"] = cursor.u16(); info["y"] = cursor.u16(); info["level"] = cursor.u8()
    elif event_type == 45:
        cursor.take(3)
    elif event_type == 46:
        cursor.take(2)
    elif event_type == 48:
        info["x"] = cursor.u16(); info["y"] = cursor.u16(); info["turf_definition"] = cursor.u16()
    elif event_type == 49:
        info["x"] = cursor.u16(); info["y"] = cursor.u16(); info["packed_damage"] = cursor.u8()
    elif event_type == 51:
        info["x"] = cursor.u16(); info["y"] = cursor.u16(); info["cell"] = cursor.u8()
    elif event_type == 52:
        info["balance"] = cursor.u16(); count = cursor.u8(); cursor.take(count)
    elif event_type == 54:
        info["x"] = cursor.u16(); info["y"] = cursor.u16()
    elif event_type == 55:
        cursor.take(8); info["kind"] = cursor.u8()
    elif event_type == 56:
        info["x"] = cursor.u16(); info["y"] = cursor.u16(); cursor.take(3)
    elif event_type == 58:
        cursor.take(2); count = cursor.u8(); cursor.take(count)
    elif event_type == 59:
        cursor.take(6)
    elif event_type == 62:
        cursor.take(2); count = cursor.u8(); cursor.take(count)
    elif event_type == 63:
        info["holder"] = cursor.entity(); info["refusal_kind"] = cursor.u8()
    elif event_type == 64:
        info["lane"] = cursor.u8(); info["ammo_definition"] = cursor.u16()
    elif event_type == 65:
        info["target_deci"] = cursor.u16(); info["running"] = bool(cursor.u8())
    elif event_type == 66:
        info["x"] = cursor.u16(); info["y"] = cursor.u16(); info["smoke"] = cursor.u8()
    elif event_type == 67:
        mask = cursor.u16(); cursor.take(7 + mask.bit_count())
    elif event_type == 69:
        info["slot"] = cursor.u8(); info["definition"] = cursor.u16(); info["rounds"] = cursor.u16()
    elif event_type == 70:
        mask = cursor.u16(); cursor.take(mask.bit_count() * 2)
    elif event_type == 60:  # PortGenTether
        info["generator"] = cursor.entity(); info["tether_kind"] = cursor.u8(); skip_rope_pins(cursor)
    elif event_type == 68:  # PortGenRoutes
        count = cursor.u8()
        if count > 4: raise ValueError("portgen route count exceeds 4")
        for _ in range(count): skip_route_run(cursor); cursor.u8()
        has_hose = cursor.u8()
        if has_hose > 1: raise ValueError("invalid portgen hose flag")
        if has_hose: skip_route_run(cursor)
    elif event_type == 71:  # CookStationDelta
        count = cursor.u8()
        if count > 4: raise ValueError("cook surface count exceeds 4")
        cursor.take(count * 15 + 1)
    elif event_type == 72:
        info["x"] = cursor.u16(); info["y"] = cursor.u16(); info["stamp"] = cursor.u32()
    elif event_type == 73:
        info["burst_permille"] = cursor.u16()
    else:
        raise ValueError(f"unsupported event type {event_type}")
    return info


def parse_delta_events(body: bytes, reagent_names, layer: int, chunk_x: int, chunk_y: int):
    cursor = Cursor(body)
    events = []
    event_type = None
    try:
        count = cursor.u8()
        for _ in range(count):
            event_type = cursor.u8()
            event = skip_chunk_event(cursor, event_type, reagent_names)
            event.update(layer=layer, chunk_x=chunk_x, chunk_y=chunk_y)
            events.append(event)
        if cursor.offset != len(body):
            return events, f"{len(body) - cursor.offset} trailing bytes"
        return events, None
    except (ValueError, IndexError) as error:
        return events, f"{error} (event_type={event_type}, offset={cursor.offset}/{len(body)})"


def skip_rope_pins(cursor: Cursor):
    count = cursor.u8()
    if count > 16:
        raise ValueError("rope pin count exceeds 16")
    cursor.take(count * 2)


def skip_route_run(cursor: Cursor):
    cursor.take(4)
    skip_rope_pins(cursor)


def skip_machine_state(cursor: Cursor):
    kind = cursor.u8(); cursor.u16(); count = cursor.u8()
    if kind >= 12:
        raise ValueError("invalid machine state kind")
    if kind == 11:
        if count > 4:
            raise ValueError("cook surface count exceeds 4")
        cursor.take(count * 15 + 1)
    else:
        if count > 40:
            raise ValueError("machine state count exceeds 40")
        cursor.take(count)


def skip_entity_state(cursor: Cursor, reagent_names=None):
    entity = cursor.entity(); definition = cursor.u16()
    flags1, flags2, flags3, flags4, flags5 = (cursor.u8() for _ in range(5))
    contained = bool(flags1 & 2)
    default_visual = bool(flags5 & 8)
    if default_visual and contained:
        raise ValueError("contained entity has default-visual state")
    state = {"contained": contained, "default_visual": default_visual}
    if not contained:
        state["x"] = cursor.u16(); state["y"] = cursor.u16()
    state["facing"] = cursor.u8(); state["visual_state"] = cursor.u16(); state["visual_direction"] = cursor.u8()
    if not contained and not default_visual:
        state["pixel_x"] = struct.unpack("<b", cursor.take(1))[0]; state["pixel_y"] = struct.unpack("<b", cursor.take(1))[0]
        state["color"] = cursor.u32(); state["visual_layer"] = cursor.f32()
    if flags1 & 1:
        state["move_from_x"] = cursor.u16(); state["move_from_y"] = cursor.u16()
        state["move_ticks_remaining"] = cursor.u8(); state["move_ticks_elapsed"] = cursor.u8()
    if contained:
        state["holder"] = cursor.entity(); state["holder_slot"] = cursor.u8(); state["wielded"] = bool(cursor.u8())
        if state["holder_slot"] == 255:
            state["embedded_zone"] = cursor.u8()
    if flags1 & 4:
        slot_mask = cursor.u32(); cursor.take(slot_mask.bit_count() * 6 + 1)
    if flags1 & 8:
        appearance = Cursor(cursor.take(29))
        appearance.take(9)
        hair = appearance.u32(); gradient = appearance.u32(); facial = appearance.u32(); eyes = appearance.u32()
        limb_mask = appearance.u32()
        limb_names = ("torso", "head", "groin", "left_arm", "right_arm", "left_hand", "right_hand", "left_leg", "right_leg", "left_foot", "right_foot")
        limb_states = ("present", "gone_clean", "gone_stump", "robotic")
        state["appearance_colors"] = {"hair": hair, "gradient": gradient, "facial": facial, "eyes": eyes}
        state["limbs"] = {name: limb_states[(limb_mask >> (index * 2)) & 3] for index, name in enumerate(limb_names)}
    if flags1 & 0x10:
        cursor.take(2)
    if flags1 & 0x20:
        cursor.take(29)
    if flags1 & 0x40:
        count = cursor.u8()
        if count > 16:
            raise ValueError("entity reagent count exceeds 16")
        capacity = cursor.u16() / 100
        cursor.take(2)
        temperature = cursor.u16() / 10
        reagents = []
        for _ in range(count):
            definition = cursor.u16()
            amount = cursor.u16() / 100
            reagent = {"definition": definition, "amount_u": amount}
            if reagent_names is not None:
                reagent["name"] = reagent_names.get(definition)
            reagents.append(reagent)
        state["capacity_u"] = capacity
        state["temperature_c"] = round(temperature, 1)
        state["reagents"] = reagents
    if flags1 & 0x80:
        compact_health = bool(flags5 & 4)
        health = cursor.take(18 if compact_health else 84)
        state["health_component_format"] = "compact" if compact_health else "full"
        if compact_health:
            state_id = health[0]
            state["health_state_id"] = state_id
            state["life_state"] = {0: "Alive", 1: "Unconscious", 2: "Critical", 3: "Dead"}.get(state_id, f"Unknown({state_id})")
            health_flags = health[1]
            limb_names = ("torso", "head", "groin", "left_arm", "right_arm", "left_hand", "right_hand", "left_leg", "right_leg", "left_foot", "right_foot")
            state["shock_level"] = health[2]
            state["revive_until_tick"] = int.from_bytes(health[3:7], "little")
            state["health_flags"] = {"burst": bool(health_flags & 1), "resting": bool(health_flags & 2),
                "sleeping": bool(health_flags & 4), "dnr": bool(health_flags & 8)}
            state["limb_health"] = {name: {"brute_stage": health[7 + index] & 3,
                "burn_stage": (health[7 + index] >> 2) & 3, "broken": bool(health[7 + index] & 16),
                "splinted": bool(health[7 + index] & 32), "bleeding": bool(health[7 + index] & 64)}
                for index, name in enumerate(limb_names)}
    if flags2 & 2:
        cursor.take(2)
    if flags2 & 1:
        length = cursor.u16(); cursor.take(length)
    if flags2 & 4:
        cursor.take(40)
    if flags2 & 8:
        cursor.take(6)
    if flags2 & 0x10:
        count = cursor.u8(); cursor.take(count * 2)
    if flags2 & 0x20:
        cursor.take(12)
    if flags2 & 0x40:
        cursor.take(8)
    if flags2 & 0x80:
        cursor.take(7)
    if flags3 & 1:
        cursor.take(4)
        temperature = cursor.u8(); cursor.take(6)
        if temperature & 0x20: cursor.take(2)
        if temperature & 0x40: cursor.take(2)
    if flags3 & 2:
        cursor.take(2)
    if flags3 & 8:
        cursor.take(2)
    if flags3 & 0x20:
        cursor.take(11)
    if flags3 & 0x40:
        skip_machine_state(cursor)
    if flags4 & 1:
        cursor.take(8)
    if flags4 & 4:
        cursor.u8()
    if flags4 & 0x10:
        cursor.take(4)
    if flags4 & 0x40:
        cursor.take(7); skip_rope_pins(cursor)
    if flags4 & 0x80:
        cursor.u8()
    if flags5 & 1:
        cursor.take(4)
    if flags5 & 0x10:
        count = cursor.u8()
        if count > 4: raise ValueError("portgen route count exceeds 4")
        for _ in range(count): skip_route_run(cursor); cursor.u8()
        has_hose = cursor.u8()
        if has_hose > 1: raise ValueError("invalid portgen hose flag")
        if has_hose: skip_route_run(cursor)
    if flags5 & 0x20:
        count = cursor.u8()
        if count == 0 or count > 32: raise ValueError("invalid supply stock count")
        cursor.take(count * 5)
    if flags5 & 0x40:
        mask = cursor.u16(); cursor.take(mask.bit_count() * 2)
    if flags5 & 0x80:
        cursor.take(4)
    return entity, definition, state


def parse_world_events(body: bytes):
    cursor = Cursor(body)
    events = []
    event_type = None
    try:
        count = cursor.u8()
        for _ in range(count):
            event_type = cursor.u8()
            event = {"type": event_type, "event": WORLD_EVENT_NAMES.get(event_type, f"UnknownWorld({event_type})")}
            if event_type == 1:
                event.update(hours=cursor.f32(), day_length_s=cursor.f32())
            elif event_type == 2:
                event["player"] = cursor.u16(); event["color"] = cursor.u32(); event["status"] = cursor.u8()
                event["loadout"] = cursor.u16(); event["flags"] = cursor.u8(); event["rank_pin"] = cursor.u16()
                event["role_hours"] = cursor.u16(); event["body_entity"] = cursor.entity()
                length = cursor.u16(); event["name"] = cursor.take(length).decode("utf-8", errors="replace")
            elif event_type == 3:
                event["player"] = cursor.u16()
            elif event_type == 4:
                event["player"] = cursor.u16(); event["crown_carrier"] = cursor.u16()
                length = cursor.u16(); event["text"] = cursor.take(length).decode("utf-8", errors="replace")
            elif event_type == 5:
                event["flags"] = cursor.u8()
            elif event_type == 6:
                event.update(area=cursor.u16(), room_flags=cursor.u8(), modes=cursor.u8(), cell_percent=cursor.u8())
                event.update(light_w=cursor.u16(), equipment_w=cursor.u16(), environment_w=cursor.u16(), status=cursor.u8())
            elif event_type in (7, 8, 13, 14, 24, 25):
                event["value"] = cursor.u8()
            elif event_type == 9:
                event["lightning"] = cursor.u16()
            elif event_type == 10:
                event.update(x=cursor.u16(), y=cursor.u16(), layer=cursor.u8(), painted_fire=bool(cursor.u8()), explosion_definition=cursor.u16())
            elif event_type == 11:
                event.update(phase=cursor.u8(), phase_deadline_tick=cursor.u32(), flags=cursor.u8(), marker_tile=cursor.u32())
            elif event_type == 12:
                packed = cursor.u32(); cue_tick = cursor.u16()
                event.update(packed=packed, cue_tick=cue_tick,
                    x=((packed & 0xFFF) << 3) + 4, y=(((packed >> 12) & 0xFFF) << 3) + 4,
                    layer=(packed >> 24) & 7, voice=(packed >> 27) & 31)
            elif event_type == 15:
                event.update(x=cursor.u16(), y=cursor.u16(), layer=cursor.u8())
            elif event_type == 16:
                slot = cursor.u8(); generation = cursor.u16(); width = cursor.u16(); height = cursor.u16()
                anchor_x = cursor.u16(); anchor_y = cursor.u16(); anchor_layer = cursor.u8(); fill_turf = cursor.u16()
                vehicle_definition = cursor.u16(); hull = cursor.entity(); live = bool(cursor.u8())
                event.update(slot=slot, generation=generation, width=width, height=height, anchor_x=anchor_x,
                    anchor_y=anchor_y, anchor_layer=anchor_layer, fill_turf=fill_turf,
                    vehicle_definition=vehicle_definition, hull=hull, live=live)
            elif event_type == 17:
                event.update(vehicle_slot=cursor.u8(), generation=cursor.u16(), phase=cursor.u8(), phase_deadline_tick=cursor.u32())
            elif event_type == 18:
                event.update(vehicle_slot=cursor.u8(), generation=cursor.u16(), engine_kind=cursor.u8())
            elif event_type == 19:
                cursor.take(22)
            elif event_type == 20:
                event["population"] = cursor.u16()
            elif event_type == 21:
                event.update(slot=cursor.u8(), stamp=cursor.u32(), layer=cursor.u8(), x=cursor.u16(), y=cursor.u16(), definition=cursor.u16())
                length = cursor.u8(); event["name"] = cursor.take(length).decode("utf-8", errors="replace")
            elif event_type == 22:
                event["command_settings"] = cursor.u64()
            elif event_type == 23:
                flags = cursor.u8(); event.update(called=bool(flags & 1), beacon_definition=cursor.u16(), ready_tick=cursor.u32(), present=bool(flags & 2), inbound=bool(flags & 4))
            elif event_type == 26:
                event.update(snow_cover=cursor.u8(), snowfall=cursor.u32())
            elif event_type == 27:
                event.update(source_x=cursor.u16(), source_y=cursor.u16(), source_layer=cursor.u8(), x=cursor.u16(), y=cursor.u16(), layer=cursor.u8(), land_tick=cursor.u32(), tube_definition=cursor.u16(), flags=cursor.u8())
            else:
                raise ValueError(f"unsupported world event type {event_type}")
            events.append(event)
        if cursor.offset != len(body):
            return events, f"{len(body) - cursor.offset} trailing world bytes"
        return events, None
    except (ValueError, IndexError) as error:
        return events, f"{error} (world_event_type={event_type}, offset={cursor.offset}/{len(body)})"


def emit(item):
    print(json.dumps(item, ensure_ascii=False, separators=(",", ":")), flush=True)


def load_asset_paths(content_root: pathlib.Path):
    content_dir = content_root.parent
    manifest = content_dir / "manifest.toml"
    mod_dirs = []
    if manifest.exists():
        for section in manifest.read_text(encoding="utf-8").split("[[mods]]")[1:]:
            mod_id = re.search(r'^\s*id\s*=\s*"([^"]+)"', section, re.MULTILINE)
            enabled = re.search(r"^\s*enabled\s*=\s*(true|false)", section, re.MULTILINE | re.IGNORECASE)
            if mod_id and (enabled is None or enabled.group(1).lower() == "true"):
                mod_dirs.append(content_dir / mod_id.group(1))
    if not mod_dirs:
        mod_dirs = [content_root]
    paths = []
    for mod_dir in mod_dirs:
        mod_manifest = mod_dir / "mod.toml"
        if not mod_manifest.exists():
            continue
        assets = re.findall(r'"((?:Converted/)?Defs/[^\"]+\.xml)"', mod_manifest.read_text(encoding="utf-8"))
        paths.extend(mod_dir / asset for asset in assets)
    return paths


def load_def_names(content_root: pathlib.Path, tag: str, network_one_based: bool = False):
    names = {}
    for file_path in load_asset_paths(content_root):
        if not file_path.exists():
            continue
        try:
            root = ET.parse(file_path).getroot()
        except ET.ParseError:
            continue
        # The game registers only direct <Defs> children, in asset order;
        # abstract parents are flattened for inheritance but aren't indexed.
        for element in root:
            if element.tag.rsplit("}", 1)[-1] != tag or element.attrib.get("Abstract", "").lower() == "true":
                continue
            definition_id = element.attrib.get("Id")
            if not definition_id:
                continue
            index = len(names) + (1 if network_one_based else 0)
            if tag == "Reagent":
                label = next((child.attrib.get("Text") for child in element if child.tag.rsplit("}", 1)[-1] == "Name"), None)
                names[index] = f"{label or definition_id.rsplit('.', 1)[-1]} [{definition_id}]"
            else:
                names[index] = definition_id
    return names


def load_reagent_names(content_root: pathlib.Path):
    return load_def_names(content_root, "Reagent", network_one_based=True)


def load_entity_names(content_root: pathlib.Path):
    return load_def_names(content_root, "Entity")


def main():
    parser = argparse.ArgumentParser(description="Decode Gruntz messages from a classic pcap capture.")
    parser.add_argument("--pcap", required=True, help="pcap path, or - for a stream on stdin")
    parser.add_argument("--server", required=True, help="server IP address used to label packet direction")
    parser.add_argument("--port", type=int, help="optional server UDP port for direction matching")
    parser.add_argument("--include-raw", action="store_true", help="write base64 UDP datagrams and complete application messages to JSONL")
    default_game_dir = pathlib.Path(os.environ.get("AHWOO_GAME_DIR", pathlib.Path.home() / "Games/Ahwoo/Gruntz"))
    parser.add_argument("--content-root", type=pathlib.Path, default=default_game_dir / "Content/Core", help="local game Content/Core used to name reagent definition indices")
    args = parser.parse_args()
    server = str(ipaddress.ip_address(args.server))
    reagent_names = load_reagent_names(args.content_root)
    entity_names = load_entity_names(args.content_root)
    turf_names = load_def_names(args.content_root, "Turf")
    entity_definitions = {}
    stream = sys.stdin.buffer if args.pcap == "-" else open(args.pcap, "rb")
    counts = defaultdict(int)
    fragments = {}
    game_fragments = {}
    fragment_sets_completed = 0
    fragment_sets_dropped = 0
    try:
        for stamp, link_type, packet in parse_pcap(stream):
            udp = udp_payload(packet, link_type)
            if not udp:
                continue
            source, source_port, target, target_port, payload = udp
            if not payload:
                continue
            direction = "server>client" if source == server and (args.port is None or source_port == args.port) else "client>server" if target == server and (args.port is None or target_port == args.port) else "other"
            if direction == "other":
                continue
            time = dt.datetime.fromtimestamp(stamp, dt.timezone.utc).isoformat(timespec="milliseconds")
            if args.include_raw:
                emit({"time": time, "direction": direction, "kind": "wire_packet", "source": source, "source_port": source_port, "target": target, "target_port": target_port, "udp_bytes": len(payload), "udp_payload_b64": base64.b64encode(payload).decode("ascii")})
            # Some RakNet implementations send the close notification as a
            # standalone datagram rather than an encapsulated reliable frame.
            if payload[0] in RAKNET_CONTROL_NAMES:
                emit({"time": time, "direction": direction, "kind": "raknet_control", "message_id": payload[0], "message": RAKNET_CONTROL_NAMES[payload[0]], "bytes": len(payload) - 1})
            for framed in app_frames(payload, fragments, direction):
                message_id = framed[0]
                captured_frame = framed
                fragment_meta = None
                if message_id == 161:
                    fragment_meta, assembled = reassemble_game_fragment(framed, game_fragments, direction)
                    if fragment_meta.get("status") == "completed":
                        fragment_sets_completed += 1
                    if fragment_meta.get("error"):
                        fragment_sets_dropped += 1
                    counts[f"{direction}:Fragment"] += 1
                    emit({"time": time, "direction": direction, "kind": "fragment", "message_id": 161, "message": "Fragment", **fragment_meta})
                    if assembled is None:
                        continue
                    framed = assembled
                    message_id = framed[0]
                if message_id < 134:
                    entry = {"time": time, "direction": direction, "kind": "raknet_payload", "message_id": message_id, "message": RAKNET_CONTROL_NAMES.get(message_id), "bytes": len(framed)}
                    if args.include_raw:
                        entry["payload_b64"] = base64.b64encode(framed).decode("ascii")
                    emit(entry)
                    continue
                name = MESSAGE_NAMES.get(message_id, "UnknownMessage")
                entry = {"time": time, "direction": direction, "kind": "message", "message_id": message_id, "message": name, "bytes": len(framed) - 1}
                if args.include_raw:
                    entry["payload_b64"] = base64.b64encode(framed).decode("ascii")
                    if captured_frame is not framed:
                        entry["reassembled_wire_fragments"] = fragment_meta["count"]
                if message_id in (137, 212):
                    details = parse_chunk_deltas(framed[1:], reagent_names, entity_names, entity_definitions, turf_names)
                    if details:
                        entry.update(details)
                elif message_id == 209:
                    try:
                        entry.update(parse_vehicle_poses(framed[1:]))
                    except (ValueError, struct.error) as error:
                        entry["decode_error"] = str(error)
                elif message_id == 207:
                    try:
                        entry.update(parse_crew_track(framed[1:]))
                    except (ValueError, struct.error) as error:
                        entry["decode_error"] = str(error)
                elif message_id == 206:
                    try:
                        entry.update(parse_crew_census(framed[1:]))
                    except (ValueError, struct.error) as error:
                        entry["decode_error"] = str(error)
                elif message_id == 232:
                    try:
                        entry.update(parse_body_verdict(framed[1:]))
                    except (ValueError, struct.error) as error:
                        entry["decode_error"] = str(error)
                elif message_id == 140:
                    try:
                        entry.update(parse_chunk_subscriptions(framed[1:]))
                    except (ValueError, struct.error) as error:
                        entry["decode_error"] = str(error)
                elif message_id in (141, 151, 153, 154, 172):
                    try:
                        entry.update(parse_client_input(message_id, framed[1:]))
                    except (ValueError, struct.error) as error:
                        entry["decode_error"] = str(error)
                elif message_id in (138, 152, 222, 223):
                    try:
                        entry.update(parse_keyframe(framed[1:], compressed=message_id in (152, 223), repair=message_id in (222, 223), entity_names=entity_names, entity_definitions=entity_definitions, reagent_names=reagent_names))
                    except (ValueError, struct.error, OSError) as error:
                        entry["decode_error"] = str(error)
                if fragment_meta and fragment_meta.get("status") == "completed":
                    entry["reassembled_from"] = {"set_id": fragment_meta["set_id"], "fragment_count": fragment_meta["count"], "captured_bytes": fragment_meta["total_bytes"]}
                counts[f"{direction}:{name}"] += 1
                emit(entry)
    finally:
        if stream is not sys.stdin.buffer:
            stream.close()
    incomplete_fragment_sets = []
    for (direction, set_id), current in sorted(game_fragments.items()):
        missing = [index for index in range(current["count"]) if index not in current["parts"]]
        incomplete_fragment_sets.append({
            "direction": direction,
            "set_id": set_id,
            "fragment_count": current["count"],
            "received_fragments": len(current["parts"]),
            "missing_indices": missing,
            "expected_bytes": current["total"],
            "received_bytes": current["written"],
        })
    fragment_sets_dropped += len(incomplete_fragment_sets)
    emit({"kind": "summary", "messages": dict(sorted(counts.items())), "game_fragment_sets_completed": fragment_sets_completed, "game_fragment_sets_dropped": fragment_sets_dropped, "incomplete_game_fragment_sets": incomplete_fragment_sets})


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, struct.error) as error:
        print(f"decode failed: {error}", file=sys.stderr)
        raise SystemExit(1)
