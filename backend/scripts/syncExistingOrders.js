const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const orders = await prisma.order.findMany({ include: { items: true, supplierOrders: true } });
  for (const order of orders) {
    if (!order.paymentTransactionId) continue;
    const tx = await prisma.paymentTransaction.findUnique({ where: { id: order.paymentTransactionId } });
    if (!tx || !tx.itemsSnapshotJson) continue;
    
    const itemsRaw = Array.isArray(tx.itemsSnapshotJson) ? tx.itemsSnapshotJson : JSON.parse(tx.itemsSnapshotJson);
    const breakdownRaw = tx.breakdownJson && typeof tx.breakdownJson === 'object' ? tx.breakdownJson : JSON.parse(tx.breakdownJson || '{}');
    
    const flattened = [];
    for (const entry of itemsRaw) {
      if (entry && Array.isArray(entry.items)) {
        for (const sub of entry.items) {
          flattened.push({
            ...sub,
            produceListingId: sub.listingId || sub.produceListingId || sub.id,
            productName: sub.cropName || sub.productName || 'Fresh Produce Lot',
            qualityGrade: sub.qualityGrade || 'GRADE_A',
            unitPrice: Number(sub.unitPrice || 0),
            quantityKg: Number(sub.quantityKg || sub.quantity || 1),
            totalPrice: Number(sub.itemSubtotal || sub.totalPrice || (sub.unitPrice * sub.quantityKg) || 0),
            supplierName: entry.supplierName || 'Verified Agricultural Producer',
            pickupAddress: entry.location || 'Farm Gate / Mandi Hub'
          });
        }
      } else {
        flattened.push(entry);
      }
    }
    
    const totalQty = flattened.reduce((s, it) => s + (Number(it.quantityKg) || 0), 0);
    const subtotal = Number(breakdownRaw.productSubtotal || breakdownRaw.subtotal || 0);
    const deliveryFee = Number(breakdownRaw.deliveryCost || breakdownRaw.freightCharge || 0);
    
    console.log(order.orderNumber, '-> new totalQty:', totalQty, 'new subtotal:', subtotal, 'items count:', flattened.length);
    for (const f of flattened) {
      console.log('   item:', f.productName, f.quantityKg + 'kg', '@ ₹' + f.unitPrice + '/kg', '₹' + f.totalPrice);
    }
    
    // Update order
    await prisma.order.update({
      where: { id: order.id },
      data: {
        totalQuantityKg: totalQty,
        subtotal: subtotal,
        deliveryFee: deliveryFee
      }
    });
    
    // Update existing order items if they had quantity 1 / price 0 / 'Fresh Produce Lot'
    if (order.items.length === 1 && flattened.length === 1) {
      const it = order.items[0];
      const f = flattened[0];
      await prisma.orderItem.update({
        where: { id: it.id },
        data: {
          productName: f.productName,
          quantityKg: f.quantityKg,
          unitPrice: f.unitPrice,
          totalPrice: f.totalPrice,
          qualityGrade: f.qualityGrade,
          produceListingId: f.produceListingId,
          supplierName: f.supplierName
        }
      });
      if (order.supplierOrders.length === 1) {
        await prisma.supplierOrder.update({
          where: { id: order.supplierOrders[0].id },
          data: {
            totalQuantityKg: f.quantityKg,
            subtotal: f.totalPrice,
            supplierName: f.supplierName
          }
        });
      }
    }
  }
}

main()
  .then(() => console.log('Historical orders updated successfully!'))
  .catch((err) => console.error(err))
  .finally(() => prisma.$disconnect());
