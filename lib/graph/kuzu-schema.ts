export const GRAPH_SCHEMA = {
  nodes: [
    {
      name: 'Supplier',
      createStatement: `
        CREATE NODE TABLE IF NOT EXISTS Supplier(
          id STRING,
          name STRING,
          dataset STRING,
          embedding FLOAT[768],
          total_spend DOUBLE,
          PRIMARY KEY(id)
        )
      `
    },
    {
      name: 'Commodity',
      createStatement: `
        CREATE NODE TABLE IF NOT EXISTS Commodity(
          id STRING,
          name STRING,
          dataset STRING,
          embedding FLOAT[768],
          PRIMARY KEY(id)
        )
      `
    },
    {
      name: 'Account',
      createStatement: `
        CREATE NODE TABLE IF NOT EXISTS Account(
          id STRING,
          name STRING,
          dataset STRING,
          embedding FLOAT[768],
          PRIMARY KEY(id)
        )
      `
    },
    {
      name: 'CostCenter',
      createStatement: `
        CREATE NODE TABLE IF NOT EXISTS CostCenter(
          id STRING,
          name STRING,
          dataset STRING,
          department STRING,
          embedding FLOAT[768],
          PRIMARY KEY(id)
        )
      `
    }
  ],
  
  edges: [
    {
      name: 'PROVIDES',
      createStatement: `
        CREATE REL TABLE IF NOT EXISTS PROVIDES(
          FROM Supplier TO Commodity,
          total_amount DOUBLE,
          frequency INT64
        )
      `
    },
    {
      name: 'USED_BY',
      createStatement: `
        CREATE REL TABLE IF NOT EXISTS USED_BY(
          FROM Account TO CostCenter,
          total_amount DOUBLE
        )
      `
    }
  ],

  vectorIndexes: [
    {
      entityType: 'Supplier',
      indexName: 'supplier_vec_idx',
      embeddingField: 'embedding',
      params: {
        mu: 30,
        ml: 60,
        metric: 'cosine',
        efc: 200
      }
    },
    {
      entityType: 'Commodity',
      indexName: 'commodity_vec_idx',
      embeddingField: 'embedding',
      params: {
        mu: 30,
        ml: 60,
        metric: 'cosine',
        efc: 200
      }
    },
    {
      entityType: 'Account',
      indexName: 'account_vec_idx',
      embeddingField: 'embedding',
      params: {
        mu: 30,
        ml: 60,
        metric: 'cosine',
        efc: 200
      }
    },
    {
      entityType: 'CostCenter',
      indexName: 'costcenter_vec_idx',
      embeddingField: 'embedding',
      params: {
        mu: 30,
        ml: 60,
        metric: 'cosine',
        efc: 200
      }
    }
  ]
}
