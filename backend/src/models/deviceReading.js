const { DataTypes } = require('sequelize');

// Raw log of everything the helmet sends. Rows are only ever inserted, never edited
// (except incident_id, which links a reading to the incident it triggered).
module.exports = (sequelize) =>
  sequelize.define(
    'DeviceReading',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      deviceUid: { type: DataTypes.STRING(50), allowNull: false },
      firebaseKey: { type: DataTypes.STRING(100) },
      eventType: { type: DataTypes.ENUM('ACCIDENT', 'SOS', 'CANCEL', 'OTHER'), allowNull: false, defaultValue: 'OTHER' },
      statusText: { type: DataTypes.STRING(100) },
      lat: { type: DataTypes.DOUBLE },
      lng: { type: DataTypes.DOUBLE },
      speedKmh: { type: DataTypes.FLOAT },
      accelPeakG: { type: DataTypes.FLOAT },
      gyroPeakDps: { type: DataTypes.FLOAT },
      tiltChange: { type: DataTypes.FLOAT },
      gripLeft: { type: DataTypes.BOOLEAN },
      gripRight: { type: DataTypes.BOOLEAN },
      payload: { type: DataTypes.JSON, allowNull: false },
      deviceTs: { type: DataTypes.DATE },
      receivedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      incidentId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    },
    { tableName: 'device_readings', underscored: true, timestamps: false }
  );
