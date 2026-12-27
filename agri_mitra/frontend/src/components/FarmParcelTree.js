import React, { useState } from 'react';
import {
  ChevronDown, ChevronRight, Check, MoreVertical, MapPin, Eye,
  Sprout, Apple, Grape, Cherry, Carrot, Wheat
} from 'lucide-react';

const cropIcons = {
  maize: Wheat,
  grape: Grape,
  cherry: Cherry,
  apple: Apple,
  carrot: Carrot,
  potato: Wheat,
  rice: Sprout,
  corn: Wheat,
  default: Sprout
};

function getCropIcon(cropName) {
  const lowerName = cropName?.toLowerCase() || '';
  for (const [key, Icon] of Object.entries(cropIcons)) {
    if (lowerName.includes(key)) return Icon;
  }
  return cropIcons.default;
}

export default function FarmParcelTree({ farms = [], onSelectionChange }) {
  const [expandedFarms, setExpandedFarms] = useState(new Set());
  const [selectedParcels, setSelectedParcels] = useState(new Set());
  const [contextMenu, setContextMenu] = useState(null);

  const toggleFarm = (farmId) => {
    const newExpanded = new Set(expandedFarms);
    if (newExpanded.has(farmId)) {
      newExpanded.delete(farmId);
    } else {
      newExpanded.add(farmId);
    }
    setExpandedFarms(newExpanded);
  };

  const toggleParcel = (parcelId) => {
    const newSelected = new Set(selectedParcels);
    if (newSelected.has(parcelId)) {
      newSelected.delete(parcelId);
    } else {
      newSelected.add(parcelId);
    }
    setSelectedParcels(newSelected);
    onSelectionChange?.(newSelected);
  };

  const toggleFarmSelection = (farm, isChecked) => {
    const newSelected = new Set(selectedParcels);
    farm.parcels.forEach(parcel => {
      if (isChecked) {
        newSelected.add(parcel.id);
      } else {
        newSelected.delete(parcel.id);
      }
    });
    setSelectedParcels(newSelected);
    onSelectionChange?.(newSelected);
  };

  const isFarmFullySelected = (farm) => {
    return farm.parcels.length > 0 && farm.parcels.every(p => selectedParcels.has(p.id));
  };

  const isFarmPartiallySelected = (farm) => {
    return farm.parcels.some(p => selectedParcels.has(p.id)) && !isFarmFullySelected(farm);
  };

  const selectedCount = selectedParcels.size;
  const totalParcels = farms.reduce((sum, farm) => sum + farm.parcels.length, 0);

  return (
    <div className="farm-parcel-tree">
      {/* Selection Bar */}
      {selectedCount > 0 && (
        <div className="selection-bar">
          <span className="selection-text">
            {selectedCount} of {totalParcels} Selected
          </span>
          <div className="selection-actions">
            <button className="selection-action-btn">Move to</button>
            <button className="selection-action-btn">Group</button>
            <button className="selection-action-btn">Ungroup</button>
            <button className="selection-action-btn danger">Delete</button>
          </div>
        </div>
      )}

      {/* Farm List */}
      <div className="farm-list">
        {farms.map(farm => (
          <FarmItem
            key={farm.id}
            farm={farm}
            isExpanded={expandedFarms.has(farm.id)}
            isFullySelected={isFarmFullySelected(farm)}
            isPartiallySelected={isFarmPartiallySelected(farm)}
            selectedParcels={selectedParcels}
            onToggleExpand={() => toggleFarm(farm.id)}
            onToggleFarmSelect={(checked) => toggleFarmSelection(farm, checked)}
            onToggleParcel={toggleParcel}
            onContextMenu={(e, parcel) => setContextMenu({ x: e.clientX, y: e.clientY, parcel })}
          />
        ))}
      </div>

      {/* Context Menu */}
      {contextMenu && (
        <div
          className="context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={() => setContextMenu(null)}
        >
          <button className="context-menu-item">View details</button>
          <button className="context-menu-item">Create management zones</button>
          <button className="context-menu-item danger">Delete</button>
        </div>
      )}
    </div>
  );
}

function FarmItem({
  farm,
  isExpanded,
  isFullySelected,
  isPartiallySelected,
  selectedParcels,
  onToggleExpand,
  onToggleFarmSelect,
  onToggleParcel,
  onContextMenu
}) {
  return (
    <div className="farm-item">
      <div className="farm-header">
        <div className="farm-checkbox-wrapper)">
          <input
            type="checkbox"
            className="farm-checkbox"
            checked={isFullySelected}
            ref={el => {
              if (el) el.indeterminate = isPartiallySelected;
            }}
            onChange={(e) => onToggleFarmSelect(e.target.checked)}
          />
        </div>
        <button
          className="farm-expand-btn"
          onClick={onToggleExpand}
        >
          {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </button>
        <div className="farm-info">
          <span className="farm-name">{farm.name}</span>
          <span className="farm-meta">
            {farm.parcels.length} parcels {farm.totalArea} ha
          </span>
        </div>
        <button className="farm-action-btn" title="View on map">
          <Eye size={16} />
        </button>
        <button className="farm-action-btn" title="More options">
          <MoreVertical size={16} />
        </button>
      </div>

      {isExpanded && (
        <div className="parcel-list">
          {farm.parcels.map(parcel => (
            <ParcelItem
              key={parcel.id}
              parcel={parcel}
              isSelected={selectedParcels.has(parcel.id)}
              onToggle={() => onToggleParcel(parcel.id)}
              onContextMenu={(e) => onContextMenu(e, parcel)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ParcelItem({ parcel, isSelected, onToggle, onContextMenu }) {
  const CropIcon = getCropIcon(parcel.crop);

  return (
    <div className="parcel-item">
      <input
        type="checkbox"
        className="parcel-checkbox"
        checked={isSelected}
        onChange={onToggle}
      />
      <div className="parcel-info">
        <span className="parcel-id">{parcel.id}</span>
        <span className="parcel-area">{parcel.area} ha</span>
      </div>
      <div className="parcel-crop">
        <CropIcon size={18} />
        <span>{parcel.crop}</span>
      </div>
      <span className="parcel-address">{parcel.address}</span>
      <button className="parcel-action-btn" title="View on map">
        <Eye size={14} />
      </button>
      <button
        className="parcel-action-btn"
        title="More options"
        onClick={onContextMenu}
      >
        <MoreVertical size={14} />
      </button>
    </div>
  );
}
