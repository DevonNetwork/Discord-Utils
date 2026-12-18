import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AccountsModule } from '../accounts/accounts.module';
import { AuthModule } from '../auth/auth.module';
import { CustomRpcController } from './custom-rpc.controller';
import { CustomRpcGatewayManager } from './custom-rpc.gateway';
import { CustomRpcGatewayClient } from './custom-rpc-gateway.client';
import { CustomRpcService } from './custom-rpc.service';
import { CustomRpcConfigEntity, CustomRpcConfigSchema } from './schemas/custom-rpc-config.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CustomRpcConfigEntity.name, schema: CustomRpcConfigSchema },
    ]),
    AuthModule,
    AccountsModule,
  ],
  controllers: [CustomRpcController],
  providers: [CustomRpcGatewayClient, CustomRpcGatewayManager, CustomRpcService],
  exports: [CustomRpcService],
})
export class CustomRpcModule {}
